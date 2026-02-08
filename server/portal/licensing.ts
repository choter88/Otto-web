import { Router } from "express";
import { randomBytes } from "crypto";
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
});

function generateHostToken(): string {
  return randomBytes(48).toString("base64url");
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

setInterval(() => {
  const now = Date.now();
  rateLimitMap.forEach((entry, key) => {
    if (now > entry.resetAt) rateLimitMap.delete(key);
  });
}, 60000);

export function createLicensingRouter(): Router {
  const router = Router();

  router.post("/activate", async (req, res) => {
    try {
      const data = activateSchema.parse(req.body);

      const rateLimitKey = `activate:${data.installationId}:${req.ip}`;
      if (rateLimit(rateLimitKey, 10, 60000)) {
        return res.status(429).json({ error: "Too many requests", errorCode: "RATE_LIMITED" });
      }

      const [codeRecord] = await db.select()
        .from(portalActivationCodes)
        .where(eq(portalActivationCodes.code, data.activationCode))
        .limit(1);

      if (!codeRecord) {
        return res.status(400).json({ error: "Invalid activation code", errorCode: "INVALID_CODE" });
      }

      const [office] = await db.select()
        .from(portalOffices)
        .where(eq(portalOffices.id, codeRecord.officeId));

      if (!office || office.status !== "ACTIVE") {
        return res.status(400).json({ error: "Office is disabled", errorCode: "OFFICE_DISABLED" });
      }

      const [existingHost] = await db.select()
        .from(portalHosts)
        .where(and(eq(portalHosts.officeId, office.id), isNull(portalHosts.deactivatedAt)));

      if (existingHost) {
        if (existingHost.installationId !== data.installationId || existingHost.hostFingerprint256 !== data.hostFingerprint256) {
          return res.status(409).json({
            error: "Another Host is already activated for this office. Use 'Replace Host' in the portal to deactivate the existing Host first.",
            errorCode: "HOST_ALREADY_ACTIVATED",
          });
        }

        const now = new Date();
        await db.update(portalHosts)
          .set({
            lastCheckinAt: now,
            appVersion: data.appVersion || existingHost.appVersion,
          })
          .where(eq(portalHosts.id, existingHost.id));

        return res.json({
          ok: true,
          officeId: office.id,
          officeName: office.name,
          status: office.status,
          hostToken: existingHost.hostToken,
          serverTime: Date.now(),
          nextCheckinDueAt: getNextCheckinDueAt(),
        });
      }

      const hostToken = generateHostToken();
      const now = new Date();
      await db.insert(portalHosts).values({
        officeId: office.id,
        installationId: data.installationId,
        hostFingerprint256: data.hostFingerprint256,
        hostToken,
        appVersion: data.appVersion || null,
        activatedAt: now,
        lastCheckinAt: now,
      });

      res.json({
        ok: true,
        officeId: office.id,
        officeName: office.name,
        status: office.status,
        hostToken,
        serverTime: Date.now(),
        nextCheckinDueAt: getNextCheckinDueAt(),
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, errorCode: "VALIDATION_ERROR" });
      }
      res.status(500).json({ error: "Internal server error", errorCode: "INTERNAL_ERROR" });
    }
  });

  router.post("/checkin", async (req, res) => {
    try {
      const data = checkinSchema.parse(req.body);

      const rateLimitKey = `checkin:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (rateLimit(rateLimitKey, 30, 60000)) {
        return res.status(429).json({ error: "Too many requests", errorCode: "RATE_LIMITED" });
      }

      const [host] = await db.select()
        .from(portalHosts)
        .where(and(eq(portalHosts.hostToken, data.hostToken), isNull(portalHosts.deactivatedAt)));

      if (!host) {
        return res.status(401).json({ error: "Invalid or deactivated host token", errorCode: "INVALID_HOST_TOKEN" });
      }

      if (host.installationId !== data.installationId || host.hostFingerprint256 !== data.hostFingerprint256) {
        return res.status(401).json({ error: "Host identity mismatch", errorCode: "HOST_MISMATCH" });
      }

      const [office] = await db.select()
        .from(portalOffices)
        .where(eq(portalOffices.id, host.officeId));

      if (!office) {
        return res.status(400).json({ error: "Office not found", errorCode: "OFFICE_NOT_FOUND" });
      }

      const now = new Date();
      await db.update(portalHosts)
        .set({
          lastCheckinAt: now,
          appVersion: data.appVersion || host.appVersion,
        })
        .where(eq(portalHosts.id, host.id));

      res.json({
        ok: true,
        status: office.status,
        serverTime: Date.now(),
        nextCheckinDueAt: getNextCheckinDueAt(),
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, errorCode: "VALIDATION_ERROR" });
      }
      res.status(500).json({ error: "Internal server error", errorCode: "INTERNAL_ERROR" });
    }
  });

  return router;
}
