// Server-side feature flag registry for the desktop spotlight system.
// Acts as a kill-switch and gradual-rollout gate. The desktop ships
// every active spotlight in `shared/feature-spotlights.ts`; what
// actually surfaces is the intersection of (a) what the desktop knows
// about and (b) what's listed here.
//
// To kill-switch a spotlight: remove its id from ENABLED_FEATURES and
// redeploy. Existing users immediately stop seeing it on their next
// poll (the desktop staleTime is 30 min).
//
// To gradually roll out: add a `rolloutPercentage` entry. The endpoint
// hashes (officeId, featureId) → 0..99 and gates on the percentage.
// 100 = everyone, 10 = ~10% of offices.

import { Router } from "express";
import { createHash } from "crypto";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { portalHosts, portalOffices } from "@shared/schema";
import { checkRateLimit } from "../rate-limit";

interface FeatureFlag {
  id: string;
  /** 0–100. Default 100 (everyone). */
  rolloutPercentage?: number;
}

const ENABLED_FEATURES: FeatureFlag[] = [
  { id: "patient-tracking-2026-05" },
];

function isInRollout(officeId: string, featureId: string, percentage: number): boolean {
  if (percentage >= 100) return true;
  if (percentage <= 0) return false;
  // Stable hash → 0..99. Same office always lands in the same bucket.
  const hash = createHash("sha256").update(`${officeId}:${featureId}`).digest();
  const bucket = hash[0] % 100;
  return bucket < percentage;
}

const checkSchema = z.object({ hostToken: z.string().min(1) });

async function verifyHostTokenLite(hostToken: string): Promise<{ officeId: string } | null> {
  const incomingHash = createHash("sha256").update(hostToken).digest("hex");
  const activeHosts = await db.select()
    .from(portalHosts)
    .where(isNull(portalHosts.deactivatedAt));
  for (const host of activeHosts) {
    if (host.hostTokenHash === incomingHash) {
      return { officeId: host.officeId };
    }
  }
  return null;
}

export function createFeatureFlagsRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.post("/", async (req, res) => {
    try {
      const data = checkSchema.parse(req.body);

      const rateLimitKey = `feature-flags:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "feature-flags", 60, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostTokenLite(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid host token", code: "INVALID_HOST_TOKEN" });
      }

      const enabled: string[] = [];
      for (const f of ENABLED_FEATURES) {
        const pct = typeof f.rolloutPercentage === "number" ? f.rolloutPercentage : 100;
        if (isInRollout(verified.officeId, f.id, pct)) {
          enabled.push(f.id);
        }
      }

      res.json({ enabledFeatureIds: enabled });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[feature-flags] check failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  return router;
}
