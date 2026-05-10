// Server-side kill-switch for the desktop spotlight system.
//
// Source of truth for "what spotlights exist" is the desktop's local
// registry (`shared/feature-spotlights.ts` in otto-job-tracker). This
// endpoint exists ONLY to take spotlights down without shipping a new
// desktop build — useful when a freshly-released spotlight has a typo,
// the wrong testid, or causes any other live problem.
//
// Default state is "everything enabled". Add an id to DISABLED_FEATURES
// to take that spotlight off the air. Within ~30 minutes (the desktop
// query staleTime) every running client stops surfacing it.
//
// Endpoint:
//   POST /license/v1/feature-flags  { hostToken } → { disabledFeatureIds }
//
// (Legacy `enabledFeatureIds` field NOT returned. The desktop reads
// `disabledFeatureIds`; missing/null is treated as "no overrides".)
//
// ── Gradual rollouts (kept as reference, not on the live path) ───────
// We may want to gate a feature to a fraction of offices later. The
// stable-bucketing helper below shows how — hash (officeId, featureId)
// to a 0..99 bucket and gate. Implementing this needs a portal admin UI
// to be useful (otherwise toggling % requires the same code edit as
// flipping kill-switch), so it's deferred. Don't reinvent: lift the
// commented helper into the live path when the day comes.

import { Router } from "express";
import { createHash } from "crypto";
import { z } from "zod";
import { isNull } from "drizzle-orm";
import { db } from "../db";
import { portalHosts } from "@shared/schema";
import { checkRateLimit } from "../rate-limit";

// ── Add a spotlight id here to suppress it across all offices ────────
const DISABLED_FEATURES = new Set<string>([
  // "patient-tracking-2026-05",  // example: kill-switch
]);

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

      res.json({
        disabledFeatureIds: Array.from(DISABLED_FEATURES),
      });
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

// ── Future: gradual rollout helper (NOT on live path) ────────────────
// When an admin UI ships, lift this back into the handler:
//
// function isInRollout(officeId: string, featureId: string, pct: number): boolean {
//   if (pct >= 100) return true;
//   if (pct <= 0) return false;
//   const hash = createHash("sha256").update(`${officeId}:${featureId}`).digest();
//   return (hash[0] % 100) < pct;
// }
