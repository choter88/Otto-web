import { Router } from "express";
import { randomBytes, createHash, timingSafeEqual } from "crypto";
import { z } from "zod";
import { and, eq, isNull, desc } from "drizzle-orm";
import { db } from "../db";
import { checkRateLimit, hashIpForRateLimit } from "../rate-limit";
import {
  portalClientRecoveries,
  portalHosts,
  portalOffices,
} from "@shared/schema";

// Client recovery tokens — see `portalClientRecoveries` comment in
// shared/schema.ts for the model.
//
// Three endpoints:
//   POST /issue    host-token authed, issues a new token (Host calls
//                  this when pairing a new Client and forwards the
//                  plaintext token back to the Client)
//   POST /lookup   public (no host token) — Client uses its stored
//                  recovery token to fetch the office's CURRENT Host
//                  discovery info. Rate-limited per token + per IP.
//   POST /revoke   host-token authed, revokes a token by its public id
//                  (so admins / the Client's uninstall flow can free
//                  it up). The hash never leaves the portal; the Host
//                  refers to issued tokens by their public id, which
//                  is returned alongside the token at issue time.

const TOKEN_BYTES = 32;

function generateRecoveryToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function verifyHostToken(hostToken: string) {
  const incomingHash = createHash("sha256").update(hostToken).digest("hex");
  const activeHosts = await db.select()
    .from(portalHosts)
    .where(isNull(portalHosts.deactivatedAt));

  let matched = null;
  for (const host of activeHosts) {
    if (host.hostTokenHash.length !== incomingHash.length) continue;
    const a = Buffer.from(host.hostTokenHash, "hex");
    const b = Buffer.from(incomingHash, "hex");
    if (a.length === b.length && timingSafeEqual(a, b)) {
      matched = host;
      break;
    }
  }
  if (!matched) return null;

  const [office] = await db.select()
    .from(portalOffices)
    .where(eq(portalOffices.id, matched.officeId));
  if (!office) return null;
  return { host: matched, office };
}

const issueSchema = z.object({
  hostToken: z.string().min(1),
  label: z.string().min(1).max(120).optional(),
}).strict();

const lookupSchema = z.object({
  recoveryToken: z.string().min(1).max(128),
}).strict();

const revokeSchema = z.object({
  hostToken: z.string().min(1),
  recoveryId: z.string().uuid(),
}).strict();

/**
 * Build the public discovery payload a Client uses to reconnect to
 * its office's CURRENT Host. Returns null when no active host is
 * registered (office is in the gap between Replace Host being
 * clicked and the new computer activating).
 */
function buildDiscovery(host: typeof portalHosts.$inferSelect | null, office: typeof portalOffices.$inferSelect): {
  hostUrl: string | null;
  fingerprint256: string | null;
  pairingCode: string | null;
  hostReplacementPending: boolean;
  updatedAt: string | null;
} {
  if (!host) {
    return {
      hostUrl: null,
      fingerprint256: null,
      pairingCode: null,
      hostReplacementPending: !!office.hostReplacementPending,
      updatedAt: null,
    };
  }
  // The Host publishes `localAddresses` (e.g. ["host.lan:5150",
  // "192.168.1.42:5150"]) on activation + each check-in. The Client
  // can race-test all of them on reconnect; we return the array
  // wrapped into the same shape the setup flow already expects.
  const addresses = Array.isArray(host.localAddresses) ? host.localAddresses as string[] : [];
  // Pick the first https-prefixed entry if any, otherwise the first
  // raw entry with https:// prepended (matching how setup builds
  // hostUrls). This is a hint — the Client should still try every
  // address on reconnect for resilience to single-IP shifts.
  const firstAddr = addresses[0];
  const hostUrl = firstAddr
    ? (firstAddr.startsWith("http") ? firstAddr : `https://${firstAddr}`)
    : null;
  return {
    hostUrl,
    fingerprint256: host.tlsFingerprint256 ?? host.hostFingerprint256 ?? null,
    pairingCode: host.pairingCode ?? null,
    hostReplacementPending: !!office.hostReplacementPending,
    updatedAt: host.connectionInfoUpdatedAt
      ? host.connectionInfoUpdatedAt.toISOString()
      : host.activatedAt.toISOString(),
  };
}

export function createClientRecoveryRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  // POST /license/v1/client-recovery/issue
  router.post("/issue", async (req, res) => {
    try {
      const data = issueSchema.parse(req.body);

      const rateLimitKey = `recovery-issue:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
      if (await checkRateLimit(rateLimitKey, "recovery-issue", 60, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const token = generateRecoveryToken();
      const [row] = await db.insert(portalClientRecoveries).values({
        officeId: verified.office.id,
        tokenHash: hashToken(token),
        label: data.label ?? null,
      }).returning();

      res.status(201).json({
        recoveryId: row.id,
        recoveryToken: token,
        label: row.label,
        createdAt: row.createdAt.toISOString(),
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[client-recovery] issue failed");
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/client-recovery/lookup — public, token-authed
  router.post("/lookup", async (req, res) => {
    try {
      const data = lookupSchema.parse(req.body);

      // Two rate limits: by hashed IP (overall lookup volume from one
      // network) and by token prefix (one Client should be polling
      // every few minutes at most). Both lenient enough for normal
      // reconnect-storm traffic during a Host replacement window.
      const ipKey = `recovery-lookup-ip:${hashIpForRateLimit(req.ip)}`;
      if (await checkRateLimit(ipKey, "recovery-lookup-ip", 120, 3600)) {
        return res.status(429).json({ error: "Too many requests" });
      }
      const tokenKey = `recovery-lookup-token:${data.recoveryToken.slice(0, 16)}`;
      if (await checkRateLimit(tokenKey, "recovery-lookup-token", 60, 3600)) {
        return res.status(429).json({ error: "Too many requests" });
      }

      const hash = hashToken(data.recoveryToken);
      const [row] = await db.select()
        .from(portalClientRecoveries)
        .where(eq(portalClientRecoveries.tokenHash, hash));

      if (!row) {
        return res.status(404).json({ error: "Recovery token not recognized" });
      }
      if (row.revokedAt) {
        return res.status(410).json({ error: "Recovery token revoked", code: "REVOKED" });
      }

      // Find the office's current active Host (the one without
      // deactivatedAt). May be absent during the Replace Host gap.
      const [activeHost] = await db.select()
        .from(portalHosts)
        .where(and(eq(portalHosts.officeId, row.officeId), isNull(portalHosts.deactivatedAt)))
        .orderBy(desc(portalHosts.activatedAt))
        .limit(1);

      const [office] = await db.select()
        .from(portalOffices)
        .where(eq(portalOffices.id, row.officeId));
      if (!office) {
        return res.status(404).json({ error: "Recovery token not recognized" });
      }

      // Best-effort update of lastUsedAt — fire-and-forget so the
      // lookup itself never blocks on this write.
      db.update(portalClientRecoveries)
        .set({ lastUsedAt: new Date() })
        .where(eq(portalClientRecoveries.id, row.id))
        .catch(() => { /* non-critical */ });

      res.json(buildDiscovery(activeHost ?? null, office));
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[client-recovery] lookup failed");
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // POST /license/v1/client-recovery/revoke
  router.post("/revoke", async (req, res) => {
    try {
      const data = revokeSchema.parse(req.body);

      const rateLimitKey = `recovery-revoke:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
      if (await checkRateLimit(rateLimitKey, "recovery-revoke", 60, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const [existing] = await db.select()
        .from(portalClientRecoveries)
        .where(and(
          eq(portalClientRecoveries.id, data.recoveryId),
          eq(portalClientRecoveries.officeId, verified.office.id),
        ));
      if (!existing) {
        return res.status(404).json({ error: "Recovery token not found" });
      }
      if (!existing.revokedAt) {
        await db.update(portalClientRecoveries)
          .set({ revokedAt: new Date() })
          .where(eq(portalClientRecoveries.id, existing.id));
      }
      res.json({ ok: true });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[client-recovery] revoke failed");
      res.status(500).json({ error: "Internal server error" });
    }
  });

  return router;
}
