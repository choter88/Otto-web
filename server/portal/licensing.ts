import { Router } from "express";
import { randomBytes, createHash, randomInt, timingSafeEqual } from "crypto";
import { z } from "zod";
import { db } from "../db";
import { portalActivationCodes, portalOffices, portalHosts, portalInviteCodes, portalFeedback, portalOfficeDailyActivity, portalOfficeRawEvents, portalOfficeAdmins, portalUsers } from "@shared/schema";
import { eq, and, isNull, lt, sql } from "drizzle-orm";
import { checkRateLimit } from "../rate-limit";
import { syncLicenseStatusFromSubscription } from "./billing";

const CHECKIN_INTERVAL_DAYS = 7;
const TRIAL_DAYS = 7;
const SOFT_GRACE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days after trial expiry

// Daily activity buckets are keyed by Pacific Time so the analytics dashboard
// shows "today" relative to the operator's wall clock instead of UTC.
const ANALYTICS_TZ = "America/Los_Angeles";
const pacificDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: ANALYTICS_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const activateSchema = z.object({
  activationCode: z.string().min(1),
  installationId: z.string().min(1),
  hostFingerprint256: z.string().min(1),
  appVersion: z.string().optional(),
});

const dailyActivitySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  actions: z.record(z.string(), z.number().int().min(0)),
  activeUsers: z.number().int().min(0),
  sessions: z.number().int().min(0),
});

const rawEventSchema = z.object({
  userIdHash: z.string().max(64),
  eventType: z.string().max(50),
  // Older hosts don't send this field; default to "app" so their events
  // continue tagging cleanly. New hosts send "tablet" for events from the
  // lab tablet UI.
  source: z.enum(["app", "tablet"]).optional().default("app"),
  metadata: z.record(z.string(), z.any()).optional().default({}),
  occurredAt: z.number().int().positive(),
});

const checkinMetricsSchema = z.object({
  activeJobs: z.number().int().min(0).optional(),
  archivedJobs: z.number().int().min(0).optional(),
  totalUsers: z.number().int().min(0).optional(),
  clientCount: z.number().int().min(0).optional(),
  tabletCount: z.number().int().min(0).optional(),
  platform: z.string().max(20).optional(),
  // Adoption / capacity signals for Otto's two attachment categories.
  // Optional — older hosts don't send them; zod strips unknowns by
  // default so the field must be declared here to survive parsing.
  orderSheetImports: z.number().int().min(0).optional(),
  jobAttachments: z.number().int().min(0).optional(),
  dailyActivity: z.array(dailyActivitySchema).max(30).optional(),
  rawEvents: z.array(rawEventSchema).max(5000).optional(),
}).optional();

const checkinSchema = z.object({
  hostToken: z.string().min(1),
  installationId: z.string().min(1),
  hostFingerprint256: z.string().min(1),
  appVersion: z.string().optional(),
  localAddresses: z.array(z.string()).optional(),
  pairingCode: z.string().max(32).optional(),
  tlsFingerprint256: z.string().max(255).optional(),
  metrics: checkinMetricsSchema,
});

function generateHostToken(): string {
  return randomBytes(48).toString("base64url");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function constantTimeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  return timingSafeEqual(bufA, bufB);
}

function getNextCheckinDueAt(): number {
  return Date.now() + CHECKIN_INTERVAL_DAYS * 24 * 60 * 60 * 1000;
}

function generateInviteCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function hashInviteCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

const hostTokenSchema = z.object({
  hostToken: z.string().min(1),
});

/**
 * Verify a hostToken from the request body and return the matched host + office.
 * Returns null if invalid, or { host, office } on success.
 */
async function verifyHostToken(hostToken: string): Promise<{ host: typeof portalHosts.$inferSelect; office: typeof portalOffices.$inferSelect } | null> {
  const incomingHash = hashToken(hostToken);

  const activeHosts = await db.select()
    .from(portalHosts)
    .where(isNull(portalHosts.deactivatedAt));

  let matchedHost = null;
  for (const host of activeHosts) {
    if (constantTimeCompare(host.hostTokenHash, incomingHash)) {
      matchedHost = host;
      break;
    }
  }

  if (!matchedHost) return null;

  const [office] = await db.select()
    .from(portalOffices)
    .where(eq(portalOffices.id, matchedHost.officeId));

  if (!office) return null;

  return { host: matchedHost, office };
}

/**
 * Compute paymentRequired and effective status for the check-in response.
 * This centralizes the trial/subscription/grace logic.
 */
function computePaymentStatus(office: typeof portalOffices.$inferSelect): {
  effectiveStatus: string;
  paymentRequired: boolean;
} {
  const now = Date.now();
  const subStatus = office.subscriptionStatus;
  const hasActiveSubscription = office.stripeSubscriptionId && ["active", "trialing"].includes(subStatus ?? "");

  // Active subscription — everything is fine
  if (hasActiveSubscription) {
    return { effectiveStatus: "ACTIVE", paymentRequired: false };
  }

  // Check trial period
  const trialEndsAt = office.trialEndsAt;
  if (trialEndsAt) {
    const trialEnd = trialEndsAt.getTime();

    if (now <= trialEnd) {
      // Within trial — fully functional, no payment needed yet
      return { effectiveStatus: "ACTIVE", paymentRequired: false };
    }

    if (now <= trialEnd + SOFT_GRACE_MS) {
      // Within 3-day soft grace after trial — functional but payment needed
      return { effectiveStatus: "ACTIVE", paymentRequired: true };
    }

    // Trial + soft grace expired — disabled
    return { effectiveStatus: "DISABLED", paymentRequired: true };
  }

  // Past due subscription with grace period
  if (subStatus === "past_due") {
    const GRACE_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;
    const pastDueAt = office.pastDueAt;
    if (pastDueAt && now - pastDueAt.getTime() > GRACE_PERIOD_MS) {
      return { effectiveStatus: "DISABLED", paymentRequired: true };
    }
    return { effectiveStatus: "GRACE", paymentRequired: true };
  }

  // Canceled/unpaid subscription
  if (subStatus === "canceled" || subStatus === "unpaid") {
    return { effectiveStatus: "DISABLED", paymentRequired: true };
  }

  // No subscription and no trial (office not yet activated) — keep current status
  return { effectiveStatus: office.status, paymentRequired: false };
}

export function createLicensingRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.post("/activate", async (req, res) => {
    try {
      const data = activateSchema.parse(req.body);

      const rateLimitKey = `activate:${data.installationId}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "license-activate", 10, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const rawCode = data.activationCode.trim();
      const uppercased = rawCode.toUpperCase();
      const stripped = uppercased.replace(/-/g, "");
      const withDashes = stripped.length === 16
        ? `${stripped.slice(0,4)}-${stripped.slice(4,8)}-${stripped.slice(8,12)}-${stripped.slice(12,16)}`
        : uppercased;

      const lookups = [uppercased, withDashes, rawCode];
      const seen = new Set<string>();
      const candidates: string[] = [];
      for (const c of lookups) {
        if (!seen.has(c)) { seen.add(c); candidates.push(c); }
      }

      let codeFound = null;
      for (const candidate of candidates) {
        const [record] = await db.select()
          .from(portalActivationCodes)
          .where(eq(portalActivationCodes.code, candidate))
          .limit(1);
        if (record) {
          codeFound = record;
          break;
        }
      }

      if (!codeFound) {
        return res.status(400).json({ error: "Invalid activation code", code: "INVALID_CODE" });
      }

      // Wrap in a transaction with FOR UPDATE to prevent race conditions
      const activationResult = await db.transaction(async (tx) => {
        // Lock the office row to serialize concurrent activation attempts
        const [office] = await tx.select()
          .from(portalOffices)
          .where(eq(portalOffices.id, codeFound!.officeId))
          .for("update");

        if (!office || office.status !== "ACTIVE") {
          return { error: true, status: 400, body: { error: "Office is disabled", code: "OFFICE_DISABLED" } } as const;
        }

        const [existingHost] = await tx.select()
          .from(portalHosts)
          .where(and(eq(portalHosts.officeId, office.id), isNull(portalHosts.deactivatedAt)));

        if (existingHost) {
          if (existingHost.installationId !== data.installationId || existingHost.hostFingerprint256 !== data.hostFingerprint256) {
            return {
              error: true,
              status: 409,
              body: {
                error: "Another Host is already activated for this office. Use 'Replace Host' in the portal to deactivate the existing Host first.",
                code: "HOST_ALREADY_ACTIVATED",
                message: "Host already activated for this office",
              },
            } as const;
          }

          const newToken = generateHostToken();
          const newTokenHash = hashToken(newToken);
          const now = new Date();
          const clientIp = req.ip || req.socket.remoteAddress || null;

          await tx.update(portalHosts)
            .set({
              hostTokenHash: newTokenHash,
              lastCheckinAt: now,
              appVersion: data.appVersion || existingHost.appVersion,
              lastSeenIp: clientIp,
            })
            .where(eq(portalHosts.id, existingHost.id));

          return {
            error: false,
            body: {
              hostToken: newToken,
              serverTime: Date.now(),
              nextCheckinDueAt: getNextCheckinDueAt(),
              status: office.status,
              currentPeriodEnd: office.currentPeriodEnd ? office.currentPeriodEnd.getTime() : null,
            },
          } as const;
        }

        const hostToken = generateHostToken();
        const hostTokenHash = hashToken(hostToken);
        const now = new Date();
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

        // Set trial start if not already set — 7-day free trial begins at activation.
        // Trial is per-user (not per-office) to prevent delete+recreate exploit.
        if (!office.trialEndsAt) {
          const [owner] = await tx
            .select({ userId: portalOfficeAdmins.userId, firstTrialAt: portalUsers.firstTrialAt })
            .from(portalOfficeAdmins)
            .innerJoin(portalUsers, eq(portalUsers.id, portalOfficeAdmins.userId))
            .where(and(eq(portalOfficeAdmins.officeId, office.id), sql`${portalOfficeAdmins.role} = 'owner'`))
            .limit(1);

          if (owner && !owner.firstTrialAt) {
            // First trial for this user — grant it
            const trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
            await tx.update(portalOffices)
              .set({ trialEndsAt })
              .where(eq(portalOffices.id, office.id));
            await tx.update(portalUsers)
              .set({ firstTrialAt: now })
              .where(eq(portalUsers.id, owner.userId));
          }
          // If owner.firstTrialAt is set, user already used their trial.
          // Office stays with trialEndsAt = null → paymentRequired = true immediately.
        }

        return {
          error: false,
          body: {
            hostToken,
            serverTime: Date.now(),
            nextCheckinDueAt: getNextCheckinDueAt(),
            status: office.status,
            currentPeriodEnd: office.currentPeriodEnd ? office.currentPeriodEnd.getTime() : null,
          },
        } as const;
      });

      if (activationResult.error) {
        return res.status(activationResult.status).json(activationResult.body);
      }
      res.json(activationResult.body);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  router.post("/checkin", async (req, res) => {
    try {
      const data = checkinSchema.parse(req.body);

      const rateLimitKey = `checkin:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "license-checkin", 30, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const incomingHash = hashToken(data.hostToken);

      const activeHosts = await db.select()
        .from(portalHosts)
        .where(isNull(portalHosts.deactivatedAt));

      let matchedHost = null;
      for (const host of activeHosts) {
        if (constantTimeCompare(host.hostTokenHash, incomingHash)) {
          matchedHost = host;
          break;
        }
      }

      if (!matchedHost) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      if (matchedHost.installationId !== data.installationId || matchedHost.hostFingerprint256 !== data.hostFingerprint256) {
        return res.status(401).json({ error: "Host identity mismatch", code: "HOST_MISMATCH" });
      }

      const [office] = await db.select()
        .from(portalOffices)
        .where(eq(portalOffices.id, matchedHost.officeId));

      if (!office) {
        return res.status(400).json({ error: "Office not found", code: "OFFICE_NOT_FOUND" });
      }

      // Compute effective status and paymentRequired using centralized logic
      const { effectiveStatus, paymentRequired } = computePaymentStatus(office);

      // Update office status if it changed
      if (effectiveStatus !== office.status) {
        await db.update(portalOffices)
          .set({ status: effectiveStatus })
          .where(eq(portalOffices.id, office.id));
      }

      const now = new Date();
      const clientIp = req.ip || req.socket.remoteAddress || null;

      const updateSet: Record<string, any> = {
        lastCheckinAt: now,
        appVersion: data.appVersion || matchedHost.appVersion,
        lastSeenIp: clientIp,
      };

      if (data.localAddresses !== undefined) {
        updateSet.localAddresses = data.localAddresses;
      }
      if (data.pairingCode !== undefined) {
        updateSet.pairingCode = data.pairingCode;
      }
      if (data.tlsFingerprint256 !== undefined) {
        updateSet.tlsFingerprint256 = data.tlsFingerprint256;
      }

      if (data.localAddresses !== undefined || data.pairingCode !== undefined || data.tlsFingerprint256 !== undefined) {
        updateSet.connectionInfoUpdatedAt = now;
      }

      // Store anonymous usage metrics (counts only, no PHI)
      if (data.metrics) {
        updateSet.metrics = data.metrics;
      }

      await db.update(portalHosts)
        .set(updateSet)
        .where(eq(portalHosts.id, matchedHost.id));

      // Ingest daily activity analytics (fire-and-forget, non-blocking)
      if (data.metrics?.dailyActivity && data.metrics.dailyActivity.length > 0) {
        try {
          for (const day of data.metrics.dailyActivity) {
            await db
              .insert(portalOfficeDailyActivity)
              .values({
                officeId: office.id,
                hostId: matchedHost.id,
                date: day.date,
                actionCounts: day.actions,
                activeUserCount: day.activeUsers,
                sessionCount: day.sessions,
              })
              .onConflictDoUpdate({
                target: [portalOfficeDailyActivity.officeId, portalOfficeDailyActivity.date],
                set: {
                  // Merge action counts: for each key, add the new count to the existing count.
                  // jsonb_object_agg rebuilds the object with summed values from both sides.
                  actionCounts: sql`(
                    SELECT COALESCE(jsonb_object_agg(key, COALESCE(old_val, 0) + COALESCE(new_val, 0)), '{}')
                    FROM (
                      SELECT
                        COALESCE(o.key, n.key) AS key,
                        o.value::int AS old_val,
                        n.value::int AS new_val
                      FROM jsonb_each_text(${portalOfficeDailyActivity.actionCounts}) o
                      FULL OUTER JOIN jsonb_each_text(excluded.action_counts) n ON o.key = n.key
                    ) merged
                  )`,
                  // Use the greater of existing or incoming values for user/session counts
                  activeUserCount: sql`GREATEST(${portalOfficeDailyActivity.activeUserCount}, excluded.active_user_count)`,
                  sessionCount: sql`${portalOfficeDailyActivity.sessionCount} + excluded.session_count`,
                  hostId: sql`excluded.host_id`,
                  updatedAt: sql`now()`,
                },
              });
          }
        } catch (e) {
          // Non-critical — don't fail the check-in if analytics ingestion fails
          console.error("Failed to ingest daily activity:", e);
        }
      }

      // Track peak concurrent connections for today (separate from historical dailyActivity batch)
      const currentClientCount = data.metrics?.clientCount ?? 0;
      const currentTabletCount = data.metrics?.tabletCount ?? 0;
      if (currentClientCount > 0 || currentTabletCount > 0) {
        try {
          const todayStr = pacificDateFormatter.format(now);
          await db
            .insert(portalOfficeDailyActivity)
            .values({
              officeId: office.id,
              hostId: matchedHost.id,
              date: todayStr,
              actionCounts: {},
              activeUserCount: 0,
              sessionCount: 0,
              peakClientCount: currentClientCount,
              peakTabletCount: currentTabletCount,
            })
            .onConflictDoUpdate({
              target: [portalOfficeDailyActivity.officeId, portalOfficeDailyActivity.date],
              set: {
                peakClientCount: sql`GREATEST(${portalOfficeDailyActivity.peakClientCount}, ${currentClientCount})`,
                peakTabletCount: sql`GREATEST(${portalOfficeDailyActivity.peakTabletCount}, ${currentTabletCount})`,
                updatedAt: sql`now()`,
              },
            });
        } catch (e) {
          console.error("Failed to track peak connections:", e);
        }
      }

      // Ingest raw usage events (fire-and-forget, non-blocking)
      if (data.metrics?.rawEvents && data.metrics.rawEvents.length > 0) {
        try {
          const rawRows = data.metrics.rawEvents.map((e) => ({
            officeId: office.id,
            hostId: matchedHost.id,
            userIdHash: e.userIdHash,
            eventType: e.eventType,
            source: e.source,
            metadata: e.metadata,
            occurredAt: new Date(e.occurredAt),
          }));
          // Batch insert in chunks of 500 to avoid oversized queries
          for (let i = 0; i < rawRows.length; i += 500) {
            await db.insert(portalOfficeRawEvents).values(rawRows.slice(i, i + 500));
          }
          // Non-blocking cleanup: remove raw events older than 30 days for this office
          setTimeout(async () => {
            try {
              const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
              await db.delete(portalOfficeRawEvents).where(
                and(
                  eq(portalOfficeRawEvents.officeId, office.id),
                  lt(portalOfficeRawEvents.occurredAt, thirtyDaysAgo),
                ),
              );
            } catch {}
          }, 0);
        } catch (e) {
          console.error("Failed to ingest raw events:", e);
        }
      }

      // Look up active invite code for this office
      const [activeInvite] = await db
        .select({ codeLast4: portalInviteCodes.codeLast4 })
        .from(portalInviteCodes)
        .where(and(eq(portalInviteCodes.officeId, office.id), eq(portalInviteCodes.status, "active")))
        .limit(1);

      // During trial (no active subscription), allow unlimited clients/tablets
      // so users can experiment freely before choosing a plan
      const isTrial = office.subscriptionStatus !== "active" && !paymentRequired;
      const planClientSlots = isTrial ? 999 : office.clientSlots;
      const planTabletSlots = isTrial ? 999 : office.tabletSlots;

      // Derive backward-compatible plan fields from new seat-based model
      const legacyTier = planClientSlots <= 2 ? "core" : "pro";
      const legacyMaxClients = planClientSlots;
      const legacyTabletAddonEnabled = planTabletSlots > 0;

      res.json({
        serverTime: Date.now(),
        nextCheckinDueAt: getNextCheckinDueAt(),
        status: effectiveStatus,
        currentInviteCodeLast4: activeInvite?.codeLast4 ?? null,
        currentPeriodEnd: office.currentPeriodEnd ? office.currentPeriodEnd.getTime() : null,
        paymentRequired,
        plan: {
          // New seat-based fields (unlimited during trial)
          clientSlots: planClientSlots,
          tabletSlots: planTabletSlots,
          // Backward-compatible legacy fields for older desktop versions
          tier: legacyTier,
          maxClients: legacyMaxClients,
          tabletAddonEnabled: legacyTabletAddonEnabled,
        },
      });
    } catch (error: any) {
      console.error("[checkin] handler threw:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/invite-code — get or create an invite code for this host's office
  router.post("/invite-code", async (req, res) => {
    try {
      const data = hostTokenSchema.parse(req.body);

      const rateLimitKey = `invite-code:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "invite-code", 20, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const { office } = verified;

      // We can't recover the original code from the hash, so always generate a fresh one.
      // Revoke any existing active codes first.
      await db
        .update(portalInviteCodes)
        .set({ status: "revoked", revokedAt: new Date() })
        .where(and(eq(portalInviteCodes.officeId, office.id), eq(portalInviteCodes.status, "active")));

      const code = generateInviteCode();
      const codeHash = hashInviteCode(code);
      const codeLast4 = code.slice(-4);
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

      await db.insert(portalInviteCodes).values({
        officeId: office.id,
        codeHash,
        codeLast4,
        expiresAt,
        maxUses: 999,
      });

      res.json({
        inviteCode: code,
        expiresAt: expiresAt.toISOString(),
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/invite-code/regenerate — revoke existing and create a new invite code
  router.post("/invite-code/regenerate", async (req, res) => {
    try {
      const data = hostTokenSchema.parse(req.body);

      const rateLimitKey = `invite-regen:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "invite-code-regen", 10, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const { office } = verified;

      // Revoke all active codes
      await db
        .update(portalInviteCodes)
        .set({ status: "revoked", revokedAt: new Date() })
        .where(and(eq(portalInviteCodes.officeId, office.id), eq(portalInviteCodes.status, "active")));

      // Create new code
      const code = generateInviteCode();
      const codeHash = hashInviteCode(code);
      const codeLast4 = code.slice(-4);
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

      await db.insert(portalInviteCodes).values({
        officeId: office.id,
        codeHash,
        codeLast4,
        expiresAt,
        maxUses: 999,
      });

      res.json({
        inviteCode: code,
        expiresAt: expiresAt.toISOString(),
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // ── Feedback submission (hostToken-authenticated) ──
  const feedbackSchema = z.object({
    hostToken: z.string().min(1),
    category: z.enum(["feature", "bug", "question", "other"]),
    message: z.string().min(10).max(2000),
    appVersion: z.string().max(50).optional(),
    platform: z.string().max(50).optional(),
  });

  router.post("/feedback", async (req, res) => {
    try {
      const data = feedbackSchema.parse(req.body);

      const rateLimitKey = `feedback:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "feedback", 10, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const incomingHash = hashToken(data.hostToken);
      const activeHosts = await db.select()
        .from(portalHosts)
        .where(isNull(portalHosts.deactivatedAt));

      let matchedHost = null;
      for (const host of activeHosts) {
        if (constantTimeCompare(host.hostTokenHash, incomingHash)) {
          matchedHost = host;
          break;
        }
      }

      if (!matchedHost) {
        return res.status(401).json({ error: "Invalid host token", code: "INVALID_HOST_TOKEN" });
      }

      await db.insert(portalFeedback).values({
        officeId: matchedHost.officeId,
        category: data.category,
        message: data.message,
        appVersion: data.appVersion || null,
        platform: data.platform || null,
      });

      res.json({ ok: true });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  return router;
}
