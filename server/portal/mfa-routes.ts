import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { portalUsers } from "@shared/schema";
import { eq } from "drizzle-orm";
import { portalAuthMiddleware } from "./auth";
import {
  generateTotpSecret,
  verifyTotp,
  otpauthUrl,
  generateRecoveryCodes,
  hashRecoveryCode,
} from "./mfa";

// SessionData.mfaOk is declared once, in ./auth (also imported here via
// portalAuthMiddleware), which is the module that establishes it at login.

const tokenSchema = z.object({ token: z.string().min(1) });

/**
 * TOTP MFA enroll/verify/disable for portal users (A6, 164.312(d)).
 * All routes are session-gated via portalAuthMiddleware — a user manages
 * only their own MFA settings, never another user's.
 */
export function createPortalMfaRouter(): Router {
  const router = Router();
  router.use(portalAuthMiddleware);

  // POST /portal/api/mfa/enroll
  // Generates a new TOTP secret and stores it (unconfirmed — mfaEnabledAt
  // stays null until verify-enroll proves possession of the authenticator).
  router.post("/enroll", async (req: any, res) => {
    try {
      const user = req.portalUser;
      if (user.mfaEnabledAt) {
        return res.status(400).json({ error: "MFA is already enabled. Disable it before re-enrolling." });
      }

      const secret = generateTotpSecret();
      await db.update(portalUsers).set({ mfaSecret: secret }).where(eq(portalUsers.id, user.id));

      res.json({
        secret,
        otpauthUrl: otpauthUrl(secret, user.email),
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // POST /portal/api/mfa/verify-enroll
  // Body: { token }. Confirms the authenticator is correctly configured,
  // flips MFA on, and issues one-time recovery codes (shown once).
  router.post("/verify-enroll", async (req: any, res) => {
    try {
      const user = req.portalUser;
      const { token } = tokenSchema.parse(req.body);

      if (!user.mfaSecret) {
        return res.status(400).json({ error: "No MFA enrollment in progress. Call /mfa/enroll first." });
      }
      if (user.mfaEnabledAt) {
        return res.status(400).json({ error: "MFA is already enabled." });
      }
      if (!verifyTotp(user.mfaSecret, token)) {
        return res.status(401).json({ error: "Invalid verification code" });
      }

      const recoveryCodes = generateRecoveryCodes();
      const recoveryHashes = recoveryCodes.map(hashRecoveryCode);

      await db
        .update(portalUsers)
        .set({ mfaEnabledAt: new Date(), mfaRecoveryHashes: recoveryHashes })
        .where(eq(portalUsers.id, user.id));

      // The user just proved possession of the second factor — treat this
      // session as MFA-satisfied so they aren't immediately locked out of
      // the rest of the portal by the mfaOk check this enrollment just turned on.
      req.session.mfaOk = true;
      await new Promise<void>((resolve, reject) => {
        req.session.save((err: any) => (err ? reject(err) : resolve()));
      });

      res.json({ ok: true, recoveryCodes });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Token is required" });
      }
      res.status(500).json({ error: error.message });
    }
  });

  // POST /portal/api/mfa/disable
  // Body: { token }. Requires a currently-valid TOTP code (not a recovery
  // code — disabling is a higher-stakes action) so a hijacked session alone
  // can't turn MFA off.
  router.post("/disable", async (req: any, res) => {
    try {
      const user = req.portalUser;
      const { token } = tokenSchema.parse(req.body);

      if (!user.mfaEnabledAt || !user.mfaSecret) {
        return res.status(400).json({ error: "MFA is not enabled." });
      }
      if (!verifyTotp(user.mfaSecret, token)) {
        return res.status(401).json({ error: "Invalid verification code" });
      }

      await db
        .update(portalUsers)
        .set({ mfaSecret: null, mfaEnabledAt: null, mfaRecoveryHashes: null })
        .where(eq(portalUsers.id, user.id));

      res.json({ ok: true });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Token is required" });
      }
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
