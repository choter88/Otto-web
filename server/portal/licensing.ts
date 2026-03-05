import { Router } from "express";
import { randomBytes, createHash, timingSafeEqual } from "crypto";
import { z } from "zod";
import { db } from "../db";
import { portalActivationCodes, portalOffices, portalHosts } from "@shared/schema";
import { eq, and, isNull } from "drizzle-orm";

const CHECKIN_INTERVAL_DAYS = 7;

const activateSchema = z.object({
  activationCode: z.string().min(1),
  installationId: z.string().min(1),
  hostFingerprint256: z.string().min(1),
  appVersion: z.string().optional(),
});

const checkinSchema = z.object({
  hostToken: z.string().min(1),
  installationId: z.string().min(1),
  hostFingerprint256: z.string().min(1),
  appVersion: z.string().optional(),
  localAddresses: z.array(z.string()).optional(),
  pairingCode: z.string().max(32).optional(),
  tlsFingerprint256: z.string().max(255).optional(),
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

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function rateLimit(key: string, maxRequests: number = 30, windowMs: number = 60000): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count++;
  if (entry.count > maxRequests) {
    return true;
  }
  return false;
}

const licensingRateLimitCleanupTimer = setInterval(() => {
  const now = Date.now();
  rateLimitMap.forEach((entry, key) => {
    if (now > entry.resetAt) rateLimitMap.delete(key);
  });
}, 60000);

if (typeof licensingRateLimitCleanupTimer.unref === "function") {
  licensingRateLimitCleanupTimer.unref();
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
      if (rateLimit(rateLimitKey, 10, 60000)) {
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

      const [office] = await db.select()
        .from(portalOffices)
        .where(eq(portalOffices.id, codeFound.officeId));

      if (!office || office.status !== "ACTIVE") {
        return res.status(400).json({ error: "Office is disabled", code: "OFFICE_DISABLED" });
      }

      const [existingHost] = await db.select()
        .from(portalHosts)
        .where(and(eq(portalHosts.officeId, office.id), isNull(portalHosts.deactivatedAt)));

      if (existingHost) {
        if (existingHost.installationId !== data.installationId || existingHost.hostFingerprint256 !== data.hostFingerprint256) {
          return res.status(409).json({
            error: "Another Host is already activated for this office. Use 'Replace Host' in the portal to deactivate the existing Host first.",
            code: "HOST_ALREADY_ACTIVATED",
            message: "Host already activated for this office",
          });
        }

        const newToken = generateHostToken();
        const newTokenHash = hashToken(newToken);
        const now = new Date();
        const clientIp = req.ip || req.socket.remoteAddress || null;

        await db.update(portalHosts)
          .set({
            hostTokenHash: newTokenHash,
            lastCheckinAt: now,
            appVersion: data.appVersion || existingHost.appVersion,
            lastSeenIp: clientIp,
          })
          .where(eq(portalHosts.id, existingHost.id));

        return res.json({
          hostToken: newToken,
          serverTime: Date.now(),
          nextCheckinDueAt: getNextCheckinDueAt(),
          status: office.status,
        });
      }

      const hostToken = generateHostToken();
      const hostTokenHash = hashToken(hostToken);
      const now = new Date();
      const clientIp = req.ip || req.socket.remoteAddress || null;

      await db.insert(portalHosts).values({
        officeId: office.id,
        installationId: data.installationId,
        hostFingerprint256: data.hostFingerprint256,
        hostTokenHash,
        appVersion: data.appVersion || null,
        activatedAt: now,
        lastCheckinAt: now,
        lastSeenIp: clientIp,
      });

      res.json({
        hostToken,
        serverTime: Date.now(),
        nextCheckinDueAt: getNextCheckinDueAt(),
        status: office.status,
      });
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
      if (rateLimit(rateLimitKey, 30, 60000)) {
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

      await db.update(portalHosts)
        .set(updateSet)
        .where(eq(portalHosts.id, matchedHost.id));

      res.json({
        serverTime: Date.now(),
        nextCheckinDueAt: getNextCheckinDueAt(),
        status: office.status,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  return router;
}
