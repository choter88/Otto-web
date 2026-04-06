import { Router } from "express";
import { createHash, randomBytes } from "crypto";
import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import {
  portalAuditEvents,
  portalDesktopClaims,
  portalHosts,
  portalIdempotencyCache,
  portalOfficeAdmins,
  portalOffices,
  portalUsers,
} from "@shared/schema";
import { portalAuthMiddleware, verifyDesktopToken } from "./auth";
import { checkRateLimit } from "../rate-limit";

const CLAIM_CODE_TTL_MS = 24 * 60 * 60 * 1000;
const CHECKIN_INTERVAL_DAYS = 7;
const CLAIM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CLAIM_GROUP_COUNT = 5;
const CLAIM_GROUP_LENGTH = 4;

const issueClaimSchema = z.object({
  officeId: z.string().uuid("Valid officeId is required"),
});

const verifyClaimSchema = z.object({
  claimCode: z.string().min(8, "Claim code is required"),
  hostFingerprint: z.string().min(8, "Host fingerprint is required"),
});

const consumeClaimSchema = z.object({
  claimCode: z.string().min(8, "Claim code is required"),
  installationId: z.string().min(3, "Installation ID is required"),
  hostFingerprint256: z.string().min(8, "Host fingerprint is required"),
  appVersion: z.string().max(64).optional(),
});

class ApiError extends Error {
  status: number;
  code: string;
  action?: string;

  constructor(status: number, code: string, message: string, action?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.action = action;
  }
}

function normalizeClaimCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function formatClaimCode(rawNormalized: string): string {
  const groups: string[] = [];
  for (let i = 0; i < rawNormalized.length; i += CLAIM_GROUP_LENGTH) {
    groups.push(rawNormalized.slice(i, i + CLAIM_GROUP_LENGTH));
  }
  return groups.join("-");
}

function hashClaimCode(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function generateClaimCode(): string {
  const byteCount = CLAIM_GROUP_COUNT * CLAIM_GROUP_LENGTH;
  const bytes = randomBytes(byteCount);
  let raw = "";
  for (let i = 0; i < byteCount; i++) {
    raw += CLAIM_ALPHABET[bytes[i] % CLAIM_ALPHABET.length];
  }
  return formatClaimCode(raw);
}

function generateHostToken(): string {
  return randomBytes(48).toString("base64url");
}

function hashHostToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function getNextCheckinDueAt(serverTime: number): number {
  return serverTime + CHECKIN_INTERVAL_DAYS * 24 * 60 * 60 * 1000;
}

function desktopStatus(rawStatus: string | null | undefined): "ACTIVE" | "DISABLED" {
  return String(rawStatus || "").toUpperCase() === "DISABLED" ? "DISABLED" : "ACTIVE";
}

function getLicenseSummary(status: string) {
  const normalized = status.toUpperCase();
  const graceMode = normalized === "GRACE";
  const readOnlyMode = normalized !== "ACTIVE" && !graceMode;
  return {
    status,
    graceMode,
    readOnlyMode,
  };
}

function getClaimLast4(normalizedClaim: string): string {
  return normalizedClaim.slice(-4);
}

async function isRateLimited(key: string, maxRequests = 20, windowMs = 60_000): Promise<boolean> {
  return checkRateLimit(key, "desktop-claims", maxRequests, Math.floor(windowMs / 1000));
}

async function assertOfficeAdmin(userId: string, officeId: string) {
  const [adminRecord] = await db
    .select()
    .from(portalOfficeAdmins)
    .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.userId, userId)))
    .limit(1);

  if (!adminRecord || !["owner", "admin"].includes(adminRecord.role)) {
    throw new ApiError(403, "NOT_AUTHORIZED", "Only office owners/admins can manage host claims.");
  }
}

async function createAuditEvent(
  params: {
    officeId: string;
    eventType:
      | "claim_code_created"
      | "claim_code_verified"
      | "claim_code_validated"
      | "claim_code_consumed"
      | "claim_code_expired"
      | "host_replaced_started"
      | "host_replaced_completed"
      | "host_activated";
    actorUserId?: string | null;
    metadata?: Record<string, unknown>;
  },
  tx: any = db,
) {
  await tx.insert(portalAuditEvents).values({
    officeId: params.officeId,
    eventType: params.eventType,
    actorUserId: params.actorUserId ?? null,
    metadata: params.metadata ?? {},
  });
}

async function expireClaimIfNeeded(claimId: string, officeId: string, tokenLast4: string, tx: any = db) {
  const [updated] = await tx
    .update(portalDesktopClaims)
    .set({ status: "expired" })
    .where(and(eq(portalDesktopClaims.id, claimId), eq(portalDesktopClaims.status, "issued")))
    .returning({ id: portalDesktopClaims.id });

  if (updated) {
    await createAuditEvent({
      officeId,
      eventType: "claim_code_expired",
      metadata: { tokenLast4 },
    }, tx);
  }
}

function toErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return {
      status: error.status,
      body: {
        error: error.message,
        code: error.code,
        action: error.action,
      },
    };
  }

  if (error instanceof z.ZodError) {
    return {
      status: 400,
      body: {
        error: error.errors[0]?.message ?? "Invalid request",
        code: "VALIDATION_ERROR",
        action: "CHECK_INPUT",
      },
    };
  }

  return {
    status: 500,
    body: {
      error: "Internal server error",
      code: "INTERNAL_ERROR",
    },
  };
}

function consumeErrorBody(message: string, code: string) {
  return {
    error: message,
    message,
    code,
    errorCode: code,
  };
}

function toConsumeErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return {
      status: error.status,
      body: consumeErrorBody(error.message, error.code),
    };
  }

  if (error instanceof z.ZodError) {
    const message = error.errors[0]?.message ?? "Invalid claim consume request.";
    return {
      status: 400,
      body: consumeErrorBody(message, "CLAIM_INVALID"),
    };
  }

  // Log the actual error so it appears in Replit logs — the generic "Request failed"
  // message hides the real cause, making debugging impossible.
  console.error("[desktop] Unhandled error in activate/consume:", error instanceof Error ? error.stack || error.message : error);

  return {
    status: 500,
    body: consumeErrorBody("Request failed. Please retry.", "REQUEST_FAILED"),
  };
}

type ValidatedClaim = {
  claim: typeof portalDesktopClaims.$inferSelect;
  office: typeof portalOffices.$inferSelect;
};

async function lookupAndValidateClaim(tokenHash: string, tx: any = db): Promise<ValidatedClaim> {
  const [claim] = await tx
    .select()
    .from(portalDesktopClaims)
    .where(eq(portalDesktopClaims.tokenHash, tokenHash))
    .limit(1);

  if (!claim) {
    throw new ApiError(404, "CLAIM_NOT_FOUND", "Claim code was not found. Generate a new code in the portal.", "GENERATE_NEW_CODE");
  }

  if (claim.status === "consumed") {
    throw new ApiError(409, "CLAIM_ALREADY_CONSUMED", "This claim code was already used. Generate a new code in the portal.", "GENERATE_NEW_CODE");
  }

  if (claim.status === "revoked") {
    throw new ApiError(400, "CLAIM_REVOKED", "This claim code is no longer valid. Generate a new code in the portal.", "GENERATE_NEW_CODE");
  }

  if (claim.status === "expired" || claim.expiresAt.getTime() <= Date.now()) {
    await expireClaimIfNeeded(claim.id, claim.officeId, claim.tokenLast4, tx);
    throw new ApiError(410, "CLAIM_EXPIRED", "This claim code has expired. Generate a new code in the portal.", "GENERATE_NEW_CODE");
  }

  const [office] = await tx
    .select()
    .from(portalOffices)
    .where(eq(portalOffices.id, claim.officeId))
    .limit(1);

  if (!office) {
    throw new ApiError(404, "CLAIM_NOT_FOUND", "Claim code is not linked to an active office.");
  }

  return { claim, office };
}

const validateClaimSchema = z.object({
  claimCode: z.string().min(8, "Claim code is required"),
});

function validateErrorBody(message: string, code: string) {
  return {
    valid: false,
    error: code,
    message,
  };
}

function toValidateErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return {
      status: error.status,
      body: validateErrorBody(error.message, error.code),
    };
  }

  if (error instanceof z.ZodError) {
    const message = error.errors[0]?.message ?? "Invalid request.";
    return {
      status: 400,
      body: validateErrorBody(message, "CLAIM_INVALID"),
    };
  }

  return {
    status: 500,
    body: validateErrorBody("Request failed. Please retry.", "REQUEST_FAILED"),
  };
}

async function validateClaimHandler(req: any, res: any) {
  try {
    const data = validateClaimSchema.parse(req.body);
    const normalized = normalizeClaimCode(data.claimCode);
    const tokenHash = hashClaimCode(normalized);

    const codeRateKey = `validate:code:${tokenHash.slice(0, 8)}`;
    if (await isRateLimited(codeRateKey, 10, 60 * 60 * 1000)) {
      throw new ApiError(429, "RATE_LIMITED", "Too many validation attempts for this code. Please wait and retry.", "RETRY_LATER");
    }

    const ipRateKey = `validate:ip:${req.ip}`;
    if (await isRateLimited(ipRateKey, 30, 60 * 60 * 1000)) {
      throw new ApiError(429, "RATE_LIMITED", "Too many validation attempts. Please wait and retry.", "RETRY_LATER");
    }

    const { claim, office } = await lookupAndValidateClaim(tokenHash);

    let claimCreator: { email: string } | null = null;
    if (claim.createdByUserId) {
      const [creator] = await db
        .select({ email: portalUsers.email })
        .from(portalUsers)
        .where(eq(portalUsers.id, claim.createdByUserId))
        .limit(1);
      claimCreator = creator ?? null;
    }

    await createAuditEvent({
      officeId: office.id,
      eventType: "claim_code_validated",
      metadata: {
        claimId: claim.id,
        tokenLast4: claim.tokenLast4,
      },
    });

    // Return only validation status — do not leak office details to
    // unauthenticated callers (F-09). Full office info is revealed
    // after the desktop authenticates and consumes the claim code.
    res.json({
      valid: true,
      claimCode: formatClaimCode(normalized),
      expiresAt: claim.expiresAt.toISOString(),
    });
  } catch (error) {
    const formatted = toValidateErrorResponse(error);
    res.status(formatted.status).json(formatted.body);
  }
}

type ConsumeBody = z.infer<typeof consumeClaimSchema>;

function consumeRateLimitKey(req: any, data: ConsumeBody, tokenHash: string): string {
  return `consume:${req.ip}:${data.hostFingerprint256}:${tokenHash.slice(0, 8)}`;
}

async function consumeClaimHandler(req: any, res: any) {
  try {
    const data = consumeClaimSchema.parse(req.body);
    const normalized = normalizeClaimCode(data.claimCode);
    const tokenHash = hashClaimCode(normalized);
    const rateKey = consumeRateLimitKey(req, data, tokenHash);

    if (await isRateLimited(rateKey, 20, 60_000)) {
      throw new ApiError(429, "RATE_LIMITED", "Too many activation attempts. Please wait and retry.", "RETRY_LATER");
    }

    const result = await db.transaction(async (tx) => {
      const [claim] = await tx
        .select()
        .from(portalDesktopClaims)
        .where(eq(portalDesktopClaims.tokenHash, tokenHash))
        .limit(1);

      if (!claim) {
        throw new ApiError(404, "CLAIM_NOT_FOUND", "Claim code was not found. Generate a new code in the portal.", "GENERATE_NEW_CODE");
      }

      if (claim.status === "consumed") {
        throw new ApiError(409, "CLAIM_USED", "This claim code was already used. Generate a new code in the portal.", "GENERATE_NEW_CODE");
      }

      if (claim.status === "revoked") {
        throw new ApiError(400, "CLAIM_INVALID", "This claim code is no longer valid. Generate a new code in the portal.", "GENERATE_NEW_CODE");
      }

      if (claim.status === "expired" || claim.expiresAt.getTime() <= Date.now()) {
        await expireClaimIfNeeded(claim.id, claim.officeId, claim.tokenLast4, tx);
        throw new ApiError(410, "CLAIM_EXPIRED", "This claim code has expired. Generate a new code in the portal.", "GENERATE_NEW_CODE");
      }

      // Lock the office row to serialize concurrent activation attempts
      const [office] = await tx
        .select()
        .from(portalOffices)
        .where(eq(portalOffices.id, claim.officeId))
        .for("update")
        .limit(1);

      if (!office) {
        throw new ApiError(404, "CLAIM_NOT_FOUND", "Claim code is not linked to an active office.");
      }

      const [activeHost] = await tx
        .select()
        .from(portalHosts)
        .where(and(eq(portalHosts.officeId, office.id), isNull(portalHosts.deactivatedAt)))
        .limit(1);

      if (activeHost) {
        // Idempotency: same installation retrying after a crash → re-issue token
        if (activeHost.installationId === data.installationId && activeHost.hostFingerprint256 === data.hostFingerprint256) {
          const hostToken = generateHostToken();
          const hostTokenHash = hashHostToken(hostToken);
          const clientIp = req.ip || req.socket.remoteAddress || null;
          const now = new Date();

          await tx.update(portalHosts)
            .set({
              hostTokenHash,
              lastCheckinAt: now,
              appVersion: data.appVersion || activeHost.appVersion,
              lastSeenIp: clientIp,
            })
            .where(eq(portalHosts.id, activeHost.id));

          let claimCreator: { email: string } | null = null;
          if (claim.createdByUserId) {
            const [creator] = await tx
              .select({ email: portalUsers.email })
              .from(portalUsers)
              .where(eq(portalUsers.id, claim.createdByUserId))
              .limit(1);
            claimCreator = creator ?? null;
          }

          const status = desktopStatus(office.status);
          const serverTime = Date.now();
          const nextCheckinDueAt = getNextCheckinDueAt(serverTime);

          return {
            ok: true,
            hostToken,
            serverTime,
            nextCheckinDueAt,
            status,
            office: {
              name: office.name,
              address: office.address,
              phone: office.phone,
              portalOfficeId: office.id,
            },
            portalUser: claimCreator ? { email: claimCreator.email } : null,
          };
        }

        // Different installation trying to activate → real conflict
        throw new ApiError(
          409,
          "HOST_ALREADY_ACTIVATED",
          "A Host computer is already active for this office. Use Replace Host computer in the portal.",
          "OPEN_REPLACE_HOST_FLOW",
        );
      }

      const now = new Date();
      const [consumedClaim] = await tx
        .update(portalDesktopClaims)
        .set({
          status: "consumed",
          consumedAt: now,
          consumedByHostFingerprint: data.hostFingerprint256,
        })
        .where(and(eq(portalDesktopClaims.id, claim.id), eq(portalDesktopClaims.status, "issued")))
        .returning();

      if (!consumedClaim) {
        throw new ApiError(409, "CLAIM_USED", "Claim code was already used. Generate a new code in the portal.", "GENERATE_NEW_CODE");
      }

      const hostToken = generateHostToken();
      const hostTokenHash = hashHostToken(hostToken);
      const clientIp = req.ip || req.socket.remoteAddress || null;

      await tx.insert(portalHosts).values({
        officeId: office.id,
        installationId: data.installationId,
        hostFingerprint256: data.hostFingerprint256,
        hostTokenHash,
        appVersion: data.appVersion || null,
        activatedAt: now,
        lastCheckinAt: now,
        lastSeenIp: clientIp,
      });

      // Combine office updates: set trial start + clear replacement flag
      const officeUpdates: Record<string, any> = {
        hostReplacementPending: false,
        hostReplacementStartedAt: null,
      };
      if (!office.trialEndsAt) {
        const TRIAL_DAYS = 7;
        officeUpdates.trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
      }
      await tx.update(portalOffices).set(officeUpdates).where(eq(portalOffices.id, office.id));

      await tx.insert(portalAuditEvents).values({
        officeId: office.id,
        eventType: "claim_code_consumed",
        metadata: {
          claimId: consumedClaim.id,
          tokenLast4: consumedClaim.tokenLast4,
          purpose: consumedClaim.purpose,
          hostFingerprintPrefix: data.hostFingerprint256.slice(0, 16),
        },
      });

      if (office.hostReplacementPending || consumedClaim.purpose === "host_replace") {
        await tx.insert(portalAuditEvents).values({
          officeId: office.id,
          eventType: "host_replaced_completed",
          metadata: {
            claimId: consumedClaim.id,
            tokenLast4: consumedClaim.tokenLast4,
          },
        });
      }

      let claimCreator: { email: string } | null = null;
      if (claim.createdByUserId) {
        const [creator] = await tx
          .select({ email: portalUsers.email })
          .from(portalUsers)
          .where(eq(portalUsers.id, claim.createdByUserId))
          .limit(1);
        claimCreator = creator ?? null;
      }

      const status = desktopStatus(office.status);
      const serverTime = Date.now();
      const nextCheckinDueAt = getNextCheckinDueAt(serverTime);

      return {
        ok: true,
        hostToken,
        serverTime,
        nextCheckinDueAt,
        status,
        office: {
          name: office.name,
          address: office.address,
          phone: office.phone,
          portalOfficeId: office.id,
        },
        portalUser: claimCreator ? { email: claimCreator.email } : null,
      };
    });

    res.status(200).json(result);
  } catch (error) {
    const formatted = toConsumeErrorResponse(error);
    res.status(formatted.status).json(formatted.body);
  }
}

async function issueClaimCode(params: {
  officeId: string;
  createdByUserId: string;
  purpose: "host_setup" | "host_replace";
}, tx: any = db) {
  await tx
    .update(portalDesktopClaims)
    .set({ status: "revoked" })
    .where(and(eq(portalDesktopClaims.officeId, params.officeId), eq(portalDesktopClaims.status, "issued")));

  const expiresAt = new Date(Date.now() + CLAIM_CODE_TTL_MS);

  let lastError: unknown = null;
  for (let i = 0; i < 6; i++) {
    const claimCode = generateClaimCode();
    const normalized = normalizeClaimCode(claimCode);
    const tokenHash = hashClaimCode(normalized);
    const tokenLast4 = getClaimLast4(normalized);

    try {
      const [claim] = await tx
        .insert(portalDesktopClaims)
        .values({
          officeId: params.officeId,
          tokenHash,
          tokenLast4,
          status: "issued",
          purpose: params.purpose,
          expiresAt,
          createdByUserId: params.createdByUserId,
        })
        .returning();

      await createAuditEvent({
        officeId: params.officeId,
        actorUserId: params.createdByUserId,
        eventType: "claim_code_created",
        metadata: {
          claimId: claim.id,
          purpose: params.purpose,
          tokenLast4,
          expiresAt: claim.expiresAt.toISOString(),
        },
      }, tx);

      return { claimCode, claim };
    } catch (error: any) {
      lastError = error;
      if (error?.code !== "23505") {
        throw error;
      }
    }
  }

  throw lastError ?? new Error("Unable to generate claim code");
}

export function createPortalDesktopRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.post("/claims", portalAuthMiddleware, async (req: any, res) => {
    try {
      const data = issueClaimSchema.parse(req.body);
      const userId = req.session.portalUserId as string;

      await assertOfficeAdmin(userId, data.officeId);

      const issued = await db.transaction(async (tx) => {
        const [office] = await tx.select().from(portalOffices).where(eq(portalOffices.id, data.officeId)).limit(1);
        if (!office) {
          throw new ApiError(404, "OFFICE_NOT_FOUND", "Office not found.");
        }

        const [activeHost] = await tx
          .select({ id: portalHosts.id })
          .from(portalHosts)
          .where(and(eq(portalHosts.officeId, data.officeId), isNull(portalHosts.deactivatedAt)))
          .limit(1);

        if (activeHost) {
          throw new ApiError(
            409,
            "ACTIVE_HOST_EXISTS",
            "This office already has an active Host computer. Use Replace Host computer first.",
            "OPEN_REPLACE_HOST_FLOW",
          );
        }

        return issueClaimCode({
          officeId: data.officeId,
          createdByUserId: userId,
          purpose: "host_setup",
        }, tx);
      });

      res.status(201).json({
        officeId: data.officeId,
        claimCode: issued.claimCode,
        tokenLast4: issued.claim.tokenLast4,
        expiresAt: issued.claim.expiresAt.toISOString(),
        singleUse: true,
      });
    } catch (error) {
      const formatted = toErrorResponse(error);
      res.status(formatted.status).json(formatted.body);
    }
  });

  router.post("/claims/verify", async (req, res) => {
    try {
      const data = verifyClaimSchema.parse(req.body);
      const normalized = normalizeClaimCode(data.claimCode);
      const tokenHash = hashClaimCode(normalized);
      const rateKey = `verify:${req.ip}:${data.hostFingerprint}:${tokenHash.slice(0, 8)}`;

      if (await isRateLimited(rateKey, 20, 60_000)) {
        throw new ApiError(429, "RATE_LIMITED", "Too many verification attempts. Please wait and retry.", "RETRY_LATER");
      }

      const [claim] = await db
        .select()
        .from(portalDesktopClaims)
        .where(eq(portalDesktopClaims.tokenHash, tokenHash))
        .limit(1);

      if (!claim) {
        throw new ApiError(400, "CLAIM_CODE_INVALID", "Claim code is invalid. Copy the latest code from the portal.", "CHECK_CODE");
      }

      if (claim.status === "consumed") {
        throw new ApiError(409, "CLAIM_CODE_USED", "This claim code was already used. Generate a new code in the portal.", "GENERATE_NEW_CODE");
      }

      if (claim.status === "revoked") {
        throw new ApiError(400, "CLAIM_CODE_REVOKED", "This claim code was replaced. Generate a new code in the portal.", "GENERATE_NEW_CODE");
      }

      if (claim.status === "expired" || claim.expiresAt.getTime() <= Date.now()) {
        await expireClaimIfNeeded(claim.id, claim.officeId, claim.tokenLast4);
        throw new ApiError(400, "CLAIM_CODE_EXPIRED", "This claim code has expired. Generate a new code in the portal.", "GENERATE_NEW_CODE");
      }

      const [office] = await db
        .select()
        .from(portalOffices)
        .where(eq(portalOffices.id, claim.officeId))
        .limit(1);

      if (!office) {
        throw new ApiError(404, "OFFICE_NOT_FOUND", "Office was not found for this claim code.");
      }

      const [activeHost] = await db
        .select({ id: portalHosts.id })
        .from(portalHosts)
        .where(and(eq(portalHosts.officeId, office.id), isNull(portalHosts.deactivatedAt)))
        .limit(1);

      if (activeHost) {
        throw new ApiError(
          409,
          "ACTIVE_HOST_EXISTS",
          "A Host computer is already active for this office. Use Replace Host computer in the portal.",
          "OPEN_REPLACE_HOST_FLOW",
        );
      }

      await createAuditEvent({
        officeId: office.id,
        eventType: "claim_code_verified",
        metadata: {
          claimId: claim.id,
          tokenLast4: claim.tokenLast4,
          hostFingerprintPrefix: data.hostFingerprint.slice(0, 16),
        },
      });

      res.json({
        office: {
          id: office.id,
          name: office.name,
        },
        license: getLicenseSummary(office.status),
        claim: {
          id: claim.id,
          purpose: claim.purpose,
          tokenLast4: claim.tokenLast4,
          expiresAt: claim.expiresAt.toISOString(),
        },
      });
    } catch (error) {
      const formatted = toErrorResponse(error);
      res.status(formatted.status).json(formatted.body);
    }
  });

  router.post("/claims/consume", consumeClaimHandler);

  router.post("/host-replace", portalAuthMiddleware, async (req: any, res) => {
    try {
      const data = issueClaimSchema.parse(req.body);
      const userId = req.session.portalUserId as string;

      await assertOfficeAdmin(userId, data.officeId);

      const issued = await db.transaction(async (tx) => {
        const [office] = await tx.select().from(portalOffices).where(eq(portalOffices.id, data.officeId)).limit(1);
        if (!office) {
          throw new ApiError(404, "OFFICE_NOT_FOUND", "Office not found.");
        }

        const now = new Date();
        await tx
          .update(portalHosts)
          .set({ deactivatedAt: now })
          .where(and(eq(portalHosts.officeId, data.officeId), isNull(portalHosts.deactivatedAt)));

        await tx
          .update(portalOffices)
          .set({
            hostReplacementPending: true,
            hostReplacementStartedAt: now,
          })
          .where(eq(portalOffices.id, data.officeId));

        await createAuditEvent({
          officeId: data.officeId,
          actorUserId: userId,
          eventType: "host_replaced_started",
          metadata: {},
        }, tx);

        return issueClaimCode({
          officeId: data.officeId,
          createdByUserId: userId,
          purpose: "host_replace",
        }, tx);
      });

      res.status(201).json({
        officeId: data.officeId,
        claimCode: issued.claimCode,
        tokenLast4: issued.claim.tokenLast4,
        expiresAt: issued.claim.expiresAt.toISOString(),
        singleUse: true,
        warning: "This recovery code is single-use and deactivates the previous Host computer.",
      });
    } catch (error) {
      const formatted = toErrorResponse(error);
      res.status(formatted.status).json(formatted.body);
    }
  });

  router.get("/history/:officeId", portalAuthMiddleware, async (req: any, res) => {
    try {
      const userId = req.session.portalUserId as string;
      const officeId = z.string().uuid().parse(req.params.officeId);
      await assertOfficeAdmin(userId, officeId);

      const events = await db
        .select({
          id: portalAuditEvents.id,
          eventType: portalAuditEvents.eventType,
          metadata: portalAuditEvents.metadata,
          createdAt: portalAuditEvents.createdAt,
          actorEmail: portalUsers.email,
        })
        .from(portalAuditEvents)
        .leftJoin(portalUsers, eq(portalAuditEvents.actorUserId, portalUsers.id))
        .where(eq(portalAuditEvents.officeId, officeId))
        .orderBy(desc(portalAuditEvents.createdAt))
        .limit(100);

      res.json(events);
    } catch (error) {
      const formatted = toErrorResponse(error);
      res.status(formatted.status).json(formatted.body);
    }
  });

  // POST /portal/api/desktop/claims/issue-and-consume
  // Auth: Bearer <desktop-token> (HMAC token from /portal/api/auth/desktop-token)
  const issueAndConsumeSchema = z.object({
    officeId: z.string().uuid("Valid officeId is required"),
    installationId: z.string().min(3, "Installation ID is required"),
    hostFingerprint256: z.string().min(8, "Host fingerprint is required"),
    appVersion: z.string().max(64).optional(),
    idempotencyKey: z.string().max(128).optional(),
  });

  router.post("/claims/issue-and-consume", async (req: any, res) => {
    try {
      // Rate limit: 5 requests per 15 minutes per IP
      const ip = req.ip || req.socket?.remoteAddress || "unknown";
      if (await checkRateLimit(ip, "issue-and-consume", 5, 15 * 60)) {
        return res.status(429).json({ error: "Too many activation attempts. Please wait and retry." });
      }

      // Validate Bearer token
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Missing or invalid Authorization header" });
      }

      const token = authHeader.slice(7);
      const secret = process.env.SESSION_SECRET || "portal-fallback-secret";
      const verified = verifyDesktopToken(token, secret);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or expired desktop token" });
      }

      const data = issueAndConsumeSchema.parse(req.body);

      // Idempotency: if the client sent an idempotencyKey and we have a cached response, return it.
      // Wrapped in try/catch: the cache is an optimization — activation must succeed even if the
      // idempotency table is missing or unreachable.
      if (data.idempotencyKey) {
        try {
          const cacheKey = `iac:${data.officeId}:${data.idempotencyKey}`;
          const [cached] = await db
            .select()
            .from(portalIdempotencyCache)
            .where(eq(portalIdempotencyCache.key, cacheKey))
            .limit(1);
          if (cached && cached.expiresAt > new Date()) {
            try {
              return res.status(200).json(JSON.parse(cached.responseJson));
            } catch {
              // corrupted cache entry — fall through to re-execute
            }
          }
        } catch {
          // Cache table missing or query failed — continue without cache
        }
      }

      // Verify user is admin/owner of this office
      await assertOfficeAdmin(verified.userId, data.officeId);

      const result = await db.transaction(async (tx) => {
        // Lock the office row to serialize concurrent activation attempts
        const [office] = await tx
          .select()
          .from(portalOffices)
          .where(eq(portalOffices.id, data.officeId))
          .for("update")
          .limit(1);

        if (!office) {
          throw new ApiError(404, "OFFICE_NOT_FOUND", "Office not found.");
        }

        const isActive = office.status === "ACTIVE";
        const isTrialing = office.subscriptionStatus === "trialing";
        if (!isActive && !isTrialing) {
          throw new ApiError(402, "SUBSCRIPTION_REQUIRED", "An active subscription is required to activate a Host computer.");
        }

        // Check for existing active host
        const [activeHost] = await tx
          .select()
          .from(portalHosts)
          .where(and(eq(portalHosts.officeId, data.officeId), isNull(portalHosts.deactivatedAt)))
          .limit(1);

        // Get portal user info (needed for both paths)
        const [user] = await tx
          .select({ email: portalUsers.email, firstName: portalUsers.firstName, lastName: portalUsers.lastName })
          .from(portalUsers)
          .where(eq(portalUsers.id, verified.userId))
          .limit(1);

        if (activeHost) {
          // This endpoint is owner/admin-authenticated (desktop token + assertOfficeAdmin).
          // If the owner is explicitly setting up their office, deactivate the stale host
          // and proceed with fresh activation. This handles the case where the desktop
          // crashed after the portal committed a host row but before persisting the token,
          // and the app generates new installationId/fingerprint on restart.
          console.log(`[issue-and-consume] Deactivating stale host ${activeHost.id} for office ${data.officeId} (activated ${activeHost.activatedAt})`);
          await tx.update(portalHosts)
            .set({ deactivatedAt: new Date() })
            .where(eq(portalHosts.id, activeHost.id));
        }

        // No active host — proceed with fresh activation
        const { claimCode, claim } = await issueClaimCode({
          officeId: data.officeId,
          createdByUserId: verified.userId,
          purpose: "host_setup",
        }, tx);

        const normalized = normalizeClaimCode(claimCode);
        const now = new Date();

        await tx
          .update(portalDesktopClaims)
          .set({
            status: "consumed",
            consumedAt: now,
            consumedByHostFingerprint: data.hostFingerprint256,
          })
          .where(eq(portalDesktopClaims.id, claim.id));

        const hostToken = generateHostToken();
        const hostTokenHash = hashHostToken(hostToken);
        const clientIp = req.ip || req.socket?.remoteAddress || null;

        await tx.insert(portalHosts).values({
          officeId: office.id,
          installationId: data.installationId,
          hostFingerprint256: data.hostFingerprint256,
          hostTokenHash,
          appVersion: data.appVersion || null,
          activatedAt: now,
          lastCheckinAt: now,
          lastSeenIp: clientIp,
        });

        // Combine office updates: set trial start + clear replacement flag
        const officeUpdates2: Record<string, any> = {
          hostReplacementPending: false,
          hostReplacementStartedAt: null,
        };
        if (!office.trialEndsAt) {
          const TRIAL_DAYS = 7;
          officeUpdates2.trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
        }
        await tx.update(portalOffices).set(officeUpdates2).where(eq(portalOffices.id, office.id));

        await tx.insert(portalAuditEvents).values({
          officeId: office.id,
          eventType: "claim_code_consumed",
          actorUserId: verified.userId,
          metadata: {
            claimId: claim.id,
            tokenLast4: claim.tokenLast4,
            purpose: "host_setup",
            method: "issue-and-consume",
            hostFingerprintPrefix: data.hostFingerprint256.slice(0, 16),
          },
        });

        const status = desktopStatus(office.status);
        const serverTime = Date.now();
        const nextCheckinDueAt = getNextCheckinDueAt(serverTime);

        return {
          ok: true,
          hostToken,
          serverTime,
          nextCheckinDueAt,
          status,
          office: {
            name: office.name,
            address: office.address,
            phone: office.phone,
            email: office.email,
            portalOfficeId: office.id,
          },
          portalUser: user ? { email: user.email, firstName: user.firstName ?? null, lastName: user.lastName ?? null } : null,
        };
      });

      // Cache the response for idempotency replay
      if (data.idempotencyKey) {
        const cacheKey = `iac:${data.officeId}:${data.idempotencyKey}`;
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour TTL
        try {
          await db
            .insert(portalIdempotencyCache)
            .values({ key: cacheKey, responseJson: JSON.stringify(result), expiresAt })
            .onConflictDoUpdate({
              target: portalIdempotencyCache.key,
              set: { responseJson: JSON.stringify(result), expiresAt },
            });
        } catch {
          // non-critical — activation succeeded, just cache failed
        }
      }

      res.status(200).json(result);
    } catch (error) {
      const formatted = toConsumeErrorResponse(error);
      res.status(formatted.status).json(formatted.body);
    }
  });

  // ── Direct activation (no claim code intermediary) ──────────────────
  // Replaces the issue-and-consume flow for new desktop clients.
  // Old clients can still call /claims/issue-and-consume (backward compat).

  const activateSchema = z.object({
    officeId: z.string().uuid("Valid officeId is required"),
    installationId: z.string().min(3, "Installation ID is required"),
    hostFingerprint256: z.string().min(8, "Host fingerprint is required"),
    appVersion: z.string().max(64).optional(),
    idempotencyKey: z.string().max(128).optional(),
    forceReplace: z.boolean().optional(), // Must be true to replace an existing active host
  });

  router.post("/activate", async (req: any, res) => {
    try {
      const ip = req.ip || req.socket?.remoteAddress || "unknown";
      if (await checkRateLimit(ip, "desktop-activate", 5, 15 * 60)) {
        return res.status(429).json({ error: "Too many activation attempts. Please wait and retry." });
      }

      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Missing or invalid Authorization header" });
      }

      const token = authHeader.slice(7);
      const secret = process.env.SESSION_SECRET || "portal-fallback-secret";
      const verified = verifyDesktopToken(token, secret);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or expired desktop token" });
      }

      const data = activateSchema.parse(req.body);

      // Idempotency check — wrapped in try/catch so a missing/broken cache table
      // never blocks activation (this was causing 500 errors before the table was created).
      if (data.idempotencyKey) {
        try {
          const cacheKey = `da:${data.officeId}:${data.idempotencyKey}`;
          const [cached] = await db
            .select()
            .from(portalIdempotencyCache)
            .where(eq(portalIdempotencyCache.key, cacheKey))
            .limit(1);
          if (cached && cached.expiresAt > new Date()) {
            try {
              return res.status(200).json(JSON.parse(cached.responseJson));
            } catch {
              // corrupted cache — fall through
            }
          }
        } catch {
          // Cache table missing or query failed — continue without cache
        }
      }

      await assertOfficeAdmin(verified.userId, data.officeId);

      const result = await db.transaction(async (tx) => {
        const [office] = await tx
          .select()
          .from(portalOffices)
          .where(eq(portalOffices.id, data.officeId))
          .for("update")
          .limit(1);

        if (!office) {
          throw new ApiError(404, "OFFICE_NOT_FOUND", "Office not found.");
        }

        const isActive = office.status === "ACTIVE";
        const isTrialing = office.subscriptionStatus === "trialing";
        if (!isActive && !isTrialing) {
          throw new ApiError(402, "SUBSCRIPTION_REQUIRED", "An active subscription is required to activate a Host computer.");
        }

        const [activeHost] = await tx
          .select()
          .from(portalHosts)
          .where(and(eq(portalHosts.officeId, data.officeId), isNull(portalHosts.deactivatedAt)))
          .limit(1);

        const [user] = await tx
          .select({ email: portalUsers.email, firstName: portalUsers.firstName, lastName: portalUsers.lastName })
          .from(portalUsers)
          .where(eq(portalUsers.id, verified.userId))
          .limit(1);

        if (activeHost) {
          // Another host is already active for this office.
          // Reject unless the caller explicitly acknowledges the replacement.
          if (!data.forceReplace) {
            throw new ApiError(
              409,
              "HOST_ALREADY_ACTIVE",
              "This office already has an active Host computer. " +
              "Setting up a new Host will deactivate the existing one. " +
              "If you intend to replace it, confirm the replacement in the setup wizard.",
            );
          }
          console.log(`[activate] Deactivating existing host ${activeHost.id} for office ${data.officeId} (activated ${activeHost.activatedAt}) — forceReplace=true`);
          await tx.update(portalHosts)
            .set({ deactivatedAt: new Date() })
            .where(eq(portalHosts.id, activeHost.id));
        }

        const hostToken = generateHostToken();
        const hostTokenHash = hashHostToken(hostToken);
        const clientIp = req.ip || req.socket?.remoteAddress || null;

        await tx.insert(portalHosts).values({
          officeId: office.id,
          installationId: data.installationId,
          hostFingerprint256: data.hostFingerprint256,
          hostTokenHash,
          appVersion: data.appVersion || null,
          activatedAt: new Date(),
          lastCheckinAt: new Date(),
          lastSeenIp: clientIp,
        });

        // Combine office updates: set trial start + clear replacement flag
        const officeUpdates3: Record<string, any> = {
          hostReplacementPending: false,
          hostReplacementStartedAt: null,
        };
        if (!office.trialEndsAt) {
          const TRIAL_DAYS = 7;
          officeUpdates3.trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
        }
        await tx.update(portalOffices).set(officeUpdates3).where(eq(portalOffices.id, office.id));

        await createAuditEvent({
          officeId: office.id,
          eventType: "host_activated",
          actorUserId: verified.userId,
          metadata: {
            method: "direct-activate",
            hostFingerprintPrefix: data.hostFingerprint256.slice(0, 16),
          },
        }, tx);

        const status = desktopStatus(office.status);
        const serverTime = Date.now();
        const nextCheckinDueAt = getNextCheckinDueAt(serverTime);

        return {
          ok: true,
          hostToken,
          serverTime,
          nextCheckinDueAt,
          status,
          office: {
            name: office.name,
            address: office.address,
            phone: office.phone,
            email: office.email,
            portalOfficeId: office.id,
          },
          portalUser: user ? { email: user.email, firstName: user.firstName ?? null, lastName: user.lastName ?? null } : null,
        };
      });

      // Cache for idempotency
      if (data.idempotencyKey) {
        const cacheKey = `da:${data.officeId}:${data.idempotencyKey}`;
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
        try {
          await db
            .insert(portalIdempotencyCache)
            .values({ key: cacheKey, responseJson: JSON.stringify(result), expiresAt })
            .onConflictDoUpdate({
              target: portalIdempotencyCache.key,
              set: { responseJson: JSON.stringify(result), expiresAt },
            });
        } catch {
          // non-critical
        }
      }

      res.status(200).json(result);
    } catch (error) {
      const formatted = toConsumeErrorResponse(error);
      res.status(formatted.status).json(formatted.body);
    }
  });

  return router;
}

export function createDesktopConsumeRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.post("/claims/consume", consumeClaimHandler);
  router.post("/claims/validate", validateClaimHandler);
  return router;
}
