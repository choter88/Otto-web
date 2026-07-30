import { Router } from "express";
import { randomBytes, createHmac, createHash } from "crypto";
import { z } from "zod";
import { db } from "../db";
import { portalAccessRequests, portalHosts, portalOfficeAdmins, portalOffices, portalUsers } from "@shared/schema";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { checkRateLimit } from "../rate-limit";
import { sendVerificationEmail, sendPasswordResetEmail } from "./email";
import { calculateMonthlyPrice } from "./pricing";
import { hashSecret, verifySecret } from "../secret-hash";
import { validatePasswordComplexity } from "../password-policy";
import { verifyTotp, verifyRecoveryCode } from "./mfa";

async function hashPassword(password: string) {
  return hashSecret(password);
}

async function comparePasswords(supplied: string, stored: string) {
  return verifySecret(supplied, stored);
}

/**
 * Upgrade-on-verify: if the stored password hash predates the v2 scrypt
 * scheme, rehash the just-verified plaintext and persist it. Failures are
 * logged but never break the login flow.
 */
async function upgradePasswordHashIfLegacy(userId: string, currentHash: string, plaintext: string): Promise<void> {
  if (currentHash.startsWith("v2:")) return;
  try {
    const upgraded = await hashSecret(plaintext);
    await db.update(portalUsers).set({ passwordHash: upgraded }).where(eq(portalUsers.id, userId));
  } catch (err) {
    console.error(`Failed to upgrade password hash for portal user ${userId}:`, err);
  }
}

const signupSchema = z.object({
  email: z.string().email("Invalid email"),
  // Complexity (length, upper/lower/digit/special) is enforced separately
  // via validatePasswordComplexity — see the /signup handler — to match
  // v1's HIPAA-compliant password policy.
  password: z.string(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
  // MFA challenge (A6, 164.312(d)). Only required when the resolved user
  // has MFA enabled; see verifyMfaChallenge / the /login and /desktop-token
  // handlers below. At most one of the two is expected per attempt.
  token: z.string().optional(),
  recoveryCode: z.string().optional(),
});

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Second factor check for a password-verified login (A6, 164.312(d)).
 * Accepts a live TOTP code OR a single-use recovery code (which is consumed
 * — removed from the stored hash list — on success so it can't be reused).
 * Caller is responsible for checking `user.mfaEnabledAt` first — this
 * function just validates whichever credential was supplied.
 */
async function verifyMfaChallenge(
  user: typeof portalUsers.$inferSelect,
  token: string | undefined,
  recoveryCode: string | undefined,
): Promise<boolean> {
  if (token && user.mfaSecret && verifyTotp(user.mfaSecret, token)) {
    return true;
  }
  if (recoveryCode && user.mfaRecoveryHashes && user.mfaRecoveryHashes.length > 0) {
    const matchIndex = user.mfaRecoveryHashes.findIndex((hash) => verifyRecoveryCode(recoveryCode, hash));
    if (matchIndex !== -1) {
      const remaining = [
        ...user.mfaRecoveryHashes.slice(0, matchIndex),
        ...user.mfaRecoveryHashes.slice(matchIndex + 1),
      ];
      await db.update(portalUsers).set({ mfaRecoveryHashes: remaining }).where(eq(portalUsers.id, user.id));
      return true;
    }
  }
  return false;
}

function getConfiguredApproverEmails(): Set<string> {
  const raw = process.env.PORTAL_APPROVER_EMAILS || "";
  const emails = raw
    .split(",")
    .map((v) => normalizeEmail(v))
    .filter(Boolean);

  return new Set(emails);
}

function isConfiguredApprover(email: string): boolean {
  return getConfiguredApproverEmails().has(normalizeEmail(email));
}

function getSuperAdminEmails(): Set<string> {
  const raw = process.env.PORTAL_SUPER_ADMIN_EMAILS || "";
  return new Set(raw.split(",").map((v) => normalizeEmail(v)).filter(Boolean));
}

export function isSuperAdmin(email: string): boolean {
  return getSuperAdminEmails().has(normalizeEmail(email));
}

/**
 * Pure predicate (A6, 164.312(d)): a super_admin who has not completed MFA
 * enrollment must be blocked from privileged super-admin routes. Non-super
 * admins are never blocked here — they're covered by the isSuperAdmin check
 * upstream, not this rule. Extracted so it's unit-testable without a DB.
 */
export function superAdminMfaBlocked(isSuper: boolean, mfaEnabledAt: Date | null | undefined): boolean {
  return isSuper && !mfaEnabledAt;
}

/**
 * Middleware: requires authenticated portal user with super-admin email AND
 * (A6, 164.312(d)) completed MFA enrollment — MFA is mandatory, not
 * advisory, for the privileged super-admin router. An un-enrolled
 * super_admin still reaches this far with a valid password session, but is
 * 403'd here until they enroll via POST /portal/api/mfa/enroll +
 * /verify-enroll, which are gated by portalAuthMiddleware (not this
 * middleware) precisely so enrollment itself is never blocked.
 */
export function requireSuperAdmin(req: any, res: any, next: any) {
  if (!req.session?.portalUserId) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  // portalUserEmail is set after session lookup — we need to do it inline
  db.select({ email: portalUsers.email, mfaEnabledAt: portalUsers.mfaEnabledAt })
    .from(portalUsers)
    .where(eq(portalUsers.id, req.session.portalUserId))
    .limit(1)
    .then(([user]) => {
      if (!user || !isSuperAdmin(user.email)) {
        return res.status(403).json({ error: "Forbidden" });
      }
      if (superAdminMfaBlocked(true, user.mfaEnabledAt)) {
        return res.status(403).json({ error: "MFA enrollment required", mfaEnrollmentRequired: true });
      }
      next();
    })
    .catch(() => res.status(500).json({ error: "Internal error" }));
}

async function getPortalUserById(userId: string) {
  const [user] = await db.select().from(portalUsers).where(eq(portalUsers.id, userId)).limit(1);
  return user ?? null;
}

async function hasOfficeAdminPrivileges(userId: string): Promise<boolean> {
  const [admin] = await db
    .select({ id: portalOfficeAdmins.id })
    .from(portalOfficeAdmins)
    .where(and(eq(portalOfficeAdmins.userId, userId), inArray(portalOfficeAdmins.role, ["owner", "admin"])))
    .limit(1);

  return Boolean(admin);
}

async function isBootstrapApprover(userId: string): Promise<boolean> {
  const [firstUser] = await db
    .select({ id: portalUsers.id })
    .from(portalUsers)
    .orderBy(asc(portalUsers.createdAt))
    .limit(1);

  return firstUser?.id === userId;
}

async function canManagePortalAccess(userId: string, email: string): Promise<boolean> {
  if (isConfiguredApprover(email)) return true;
  if (await isBootstrapApprover(userId)) return true;
  return hasOfficeAdminPrivileges(userId);
}

const DESKTOP_TOKEN_TTL_MS = 15 * 60 * 1000;

function createDesktopToken(userId: string, secret: string): { token: string; expiresAt: Date } {
  const expiresAt = new Date(Date.now() + DESKTOP_TOKEN_TTL_MS);
  const payload = `${userId}:${expiresAt.getTime()}`;
  const hmac = createHmac("sha256", secret).update(payload).digest("base64url");
  const token = Buffer.from(`${payload}:${hmac}`).toString("base64url");
  return { token, expiresAt };
}

async function isDesktopTokenRateLimited(email: string): Promise<boolean> {
  return checkRateLimit(email, "desktop-token", 5, 15 * 60);
}

declare module "express-session" {
  interface SessionData {
    portalUserId?: string;
    // Set true only after a successful MFA step at login (or immediately
    // after enrollment completes — see mfa-routes.ts verify-enroll). A6,
    // 164.312(d).
    mfaOk?: boolean;
  }
}

export async function portalAuthMiddleware(req: any, res: any, next: any) {
  try {
    if (!req.session?.portalUserId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const user = await getPortalUserById(req.session.portalUserId);
    if (!user) {
      req.session.portalUserId = undefined;
      return res.status(401).json({ error: "User not found" });
    }

    // MFA-enabled users must have cleared the second factor for THIS
    // session — a session established before MFA was enabled doesn't get
    // grandfathered in.
    if (user.mfaEnabledAt && !req.session.mfaOk) {
      return res.status(401).json({ error: "MFA verification required", mfaRequired: true });
    }

    req.portalUser = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function createPortalAuthRouter(): Router {
  const router = Router();

  router.post("/signup", async (req, res) => {
    try {
      // Rate limit: 5 signups per IP per hour (F-11)
      if (await checkRateLimit(req.ip || "unknown", "portal-signup", 5, 3600)) {
        return res.status(429).json({ error: "Too many signup attempts. Please try again later." });
      }
      const data = signupSchema.parse(req.body);
      const normalizedEmail = normalizeEmail(data.email);

      const passwordValidation = validatePasswordComplexity(data.password);
      if (!passwordValidation.valid) {
        return res.status(400).json({
          error: "Password does not meet complexity requirements",
          details: passwordValidation.errors,
        });
      }

      const existing = await db.select().from(portalUsers).where(eq(portalUsers.email, normalizedEmail)).limit(1);
      if (existing.length > 0) {
        return res.status(400).json({ error: "Email already registered" });
      }

      const passwordHash = await hashPassword(data.password);
      const verificationToken = randomBytes(32).toString("base64url");
      const verificationTokenHash = createHash("sha256").update(verificationToken).digest("hex");
      const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const [user] = await db.insert(portalUsers).values({
        email: normalizedEmail,
        passwordHash,
        emailVerificationTokenHash: verificationTokenHash,
        emailVerificationExpiresAt: verificationExpiresAt,
      }).returning();

      // Regenerate session to prevent session fixation (F-04)
      await new Promise<void>((resolve, reject) => {
        req.session.regenerate((err: any) => err ? reject(err) : resolve());
      });
      req.session.portalUserId = user.id;
      await new Promise<void>((resolve, reject) => {
        req.session.save((err: any) => err ? reject(err) : resolve());
      });

      // Fire-and-forget — don't let email failure block signup
      sendVerificationEmail(normalizedEmail, verificationToken, null).catch(() => {});

      const canApproveAccess = await canManagePortalAccess(user.id, user.email);
      res.status(201).json({
        id: user.id,
        email: user.email,
        canApproveAccess,
        emailVerified: false,
        pendingApproval: false,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  router.post("/login", async (req, res) => {
    try {
      // Rate limit: 10 login attempts per IP per 15 minutes (F-11)
      if (await checkRateLimit(req.ip || "unknown", "portal-login", 10, 900)) {
        return res.status(429).json({ error: "Too many login attempts. Please try again later." });
      }
      const data = loginSchema.parse(req.body);

      const [user] = await db.select().from(portalUsers).where(eq(portalUsers.email, normalizeEmail(data.email))).limit(1);
      if (!user || !(await comparePasswords(data.password, user.passwordHash))) {
        return res.status(401).json({ error: "Invalid email or password" });
      }
      await upgradePasswordHashIfLegacy(user.id, user.passwordHash, data.password);

      // MFA gate (A6, 164.312(d)) — must pass BEFORE the session is
      // established. Do not set req.session.portalUserId until this clears.
      let mfaJustVerified = false;
      if (user.mfaEnabledAt) {
        if (!data.token && !data.recoveryCode) {
          return res.json({ mfaRequired: true });
        }
        if (!(await verifyMfaChallenge(user, data.token, data.recoveryCode))) {
          return res.status(401).json({ error: "Invalid verification code" });
        }
        mfaJustVerified = true;
      }

      const canApproveAccess = await canManagePortalAccess(user.id, user.email);
      // Regenerate session to prevent session fixation (F-04)
      await new Promise<void>((resolve, reject) => {
        req.session.regenerate((err: any) => err ? reject(err) : resolve());
      });
      req.session.portalUserId = user.id;
      if (mfaJustVerified) {
        req.session.mfaOk = true;
      }
      await new Promise<void>((resolve, reject) => {
        req.session.save((err: any) => err ? reject(err) : resolve());
      });
      res.json({
        id: user.id,
        email: user.email,
        canApproveAccess,
        // super_admins must enroll MFA — nudge (not block) so they can still
        // reach the portal to complete enrollment via POST /mfa/enroll.
        mfaEnrollmentRequired: !user.mfaEnabledAt && isSuperAdmin(user.email),
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  router.post("/logout", (req, res) => {
    req.session.destroy((err: any) => {
      if (err) return res.status(500).json({ error: "Failed to logout" });
      res.json({ ok: true });
    });
  });

  router.get("/session", async (req, res) => {
    if (!req.session?.portalUserId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const [user] = await db.select().from(portalUsers).where(eq(portalUsers.id, req.session.portalUserId)).limit(1);
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }

    const canApproveAccess = await canManagePortalAccess(user.id, user.email);
    res.json({
      id: user.id,
      email: user.email,
      canApproveAccess,
      emailVerified: !!user.emailVerifiedAt,
      isSuperAdmin: isSuperAdmin(user.email),
      // Drives the /security screen and the super_admin enrollment nudge (A6,
      // 164.312(d)). Never expose mfaSecret or the recovery hashes.
      mfaEnabled: !!user.mfaEnabledAt,
    });
  });

  // POST /portal/api/auth/verify-email
  router.post("/verify-email", async (req, res) => {
    try {
      const { token } = z.object({ token: z.string().min(1) }).parse(req.body);
      const tokenHash = createHash("sha256").update(token).digest("hex");

      const [user] = await db
        .select()
        .from(portalUsers)
        .where(eq(portalUsers.emailVerificationTokenHash, tokenHash))
        .limit(1);

      if (!user) return res.status(400).json({ error: "Invalid or expired verification link" });
      if (user.emailVerifiedAt) return res.json({ ok: true, alreadyVerified: true });
      if (user.emailVerificationExpiresAt && user.emailVerificationExpiresAt.getTime() < Date.now()) {
        return res.status(400).json({ error: "Verification link has expired. Please request a new one." });
      }

      await db
        .update(portalUsers)
        .set({
          emailVerifiedAt: new Date(),
          emailVerificationTokenHash: null,
          emailVerificationExpiresAt: null,
        })
        .where(eq(portalUsers.id, user.id));

      res.json({ ok: true });
    } catch (error: any) {
      if (error instanceof z.ZodError) return res.status(400).json({ error: "Invalid token" });
      res.status(500).json({ error: error.message });
    }
  });

  // POST /portal/api/auth/resend-verification
  router.post("/resend-verification", async (req, res) => {
    try {
      if (!req.session?.portalUserId) return res.status(401).json({ error: "Not authenticated" });

      const [user] = await db.select().from(portalUsers).where(eq(portalUsers.id, req.session.portalUserId)).limit(1);
      if (!user) return res.status(401).json({ error: "User not found" });
      if (user.emailVerifiedAt) return res.json({ ok: true, alreadyVerified: true });

      const token = randomBytes(32).toString("base64url");
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      await db
        .update(portalUsers)
        .set({ emailVerificationTokenHash: tokenHash, emailVerificationExpiresAt: expiresAt })
        .where(eq(portalUsers.id, user.id));

      await sendVerificationEmail(user.email, token, user.firstName);
      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  router.get("/access-requests", portalAuthMiddleware, async (req: any, res) => {
    const currentUser = req.portalUser ?? null;
    if (!currentUser) return res.status(401).json({ error: "Not authenticated" });

    const allowed = await canManagePortalAccess(currentUser.id, currentUser.email);
    if (!allowed) {
      return res.status(403).json({ error: "Not authorized to review access requests" });
    }

    const requests = await db
      .select({
        id: portalAccessRequests.id,
        userId: portalAccessRequests.userId,
        email: portalAccessRequests.email,
        status: portalAccessRequests.status,
        requestedAt: portalAccessRequests.requestedAt,
      })
      .from(portalAccessRequests)
      .where(eq(portalAccessRequests.status, "pending"))
      .orderBy(asc(portalAccessRequests.requestedAt));

    res.json(requests);
  });

  router.post("/access-requests/:requestId/approve", portalAuthMiddleware, async (req: any, res) => {
    const currentUser = req.portalUser ?? null;
    if (!currentUser) return res.status(401).json({ error: "Not authenticated" });

    const allowed = await canManagePortalAccess(currentUser.id, currentUser.email);
    if (!allowed) {
      return res.status(403).json({ error: "Not authorized to approve requests" });
    }

    const { requestId } = req.params;

    const [accessRequest] = await db
      .select()
      .from(portalAccessRequests)
      .where(eq(portalAccessRequests.id, requestId))
      .limit(1);

    if (!accessRequest) {
      return res.status(404).json({ error: "Access request not found" });
    }

    if (accessRequest.status !== "pending") {
      return res.status(400).json({ error: "Access request has already been reviewed" });
    }

    const [updated] = await db
      .update(portalAccessRequests)
      .set({
        status: "approved",
        reviewedAt: new Date(),
        reviewedByUserId: currentUser.id,
      })
      .where(eq(portalAccessRequests.id, requestId))
      .returning({
        id: portalAccessRequests.id,
        userId: portalAccessRequests.userId,
        email: portalAccessRequests.email,
        status: portalAccessRequests.status,
      });

    res.json({
      ok: true,
      request: updated,
      message: `${updated.email} has been approved and can now sign in.`,
    });
  });

  router.post("/desktop-token", async (req, res) => {
    try {
      const data = loginSchema.parse(req.body);
      const normalizedEmail = normalizeEmail(data.email);

      if (await isDesktopTokenRateLimited(normalizedEmail)) {
        return res.status(429).json({ error: "Too many attempts. Please wait and try again." });
      }

      const [user] = await db.select().from(portalUsers).where(eq(portalUsers.email, normalizedEmail)).limit(1);
      if (!user || !(await comparePasswords(data.password, user.passwordHash))) {
        return res.status(401).json({ error: "Invalid email or password" });
      }
      await upgradePasswordHashIfLegacy(user.id, user.passwordHash, data.password);

      // MFA gate (A6, 164.312(d)) — this is a second, parallel password path
      // (the Otto Desktop app's own login screen, entered interactively by
      // an office admin/owner — NOT a headless/unattended client), so it
      // gets the same challenge as /login before a token is issued.
      if (user.mfaEnabledAt) {
        if (!data.token && !data.recoveryCode) {
          return res.json({ mfaRequired: true });
        }
        if (!(await verifyMfaChallenge(user, data.token, data.recoveryCode))) {
          return res.status(401).json({ error: "Invalid verification code" });
        }
      }

      const secret = process.env.SESSION_SECRET || "portal-fallback-secret";
      const { token, expiresAt } = createDesktopToken(user.id, secret);

      const adminRecords = await db.select({
        officeId: portalOfficeAdmins.officeId,
        role: portalOfficeAdmins.role,
      })
        .from(portalOfficeAdmins)
        .where(eq(portalOfficeAdmins.userId, user.id));

      const offices = [];
      for (const admin of adminRecords) {
        const [office] = await db.select({
          id: portalOffices.id,
          name: portalOffices.name,
          status: portalOffices.status,
          address: portalOffices.address,
          phone: portalOffices.phone,
          email: portalOffices.email,
          subscriptionStatus: portalOffices.subscriptionStatus,
        })
          .from(portalOffices)
          .where(eq(portalOffices.id, admin.officeId))
          .limit(1);

        if (!office) continue;

        const [host] = await db.select({
          localAddresses: portalHosts.localAddresses,
          pairingCode: portalHosts.pairingCode,
          tlsFingerprint256: portalHosts.tlsFingerprint256,
          connectionInfoUpdatedAt: portalHosts.connectionInfoUpdatedAt,
          lastCheckinAt: portalHosts.lastCheckinAt,
        })
          .from(portalHosts)
          .where(and(eq(portalHosts.officeId, admin.officeId), isNull(portalHosts.deactivatedAt)))
          .limit(1);

        offices.push({
          officeId: office.id,
          officeName: office.name,
          role: admin.role,
          address: office.address,
          phone: office.phone,
          email: office.email,
          subscriptionStatus: office.subscriptionStatus,
          host: host?.localAddresses ? {
            localAddresses: host.localAddresses,
            pairingCode: host.pairingCode,
            tlsFingerprint256: host.tlsFingerprint256,
            lastCheckinAt: host.lastCheckinAt,
          } : null,
        });
      }

      res.json({
        token,
        expiresAt: expiresAt.toISOString(),
        user: { id: user.id, email: user.email, firstName: user.firstName ?? null, lastName: user.lastName ?? null },
        offices,
        // super_admins must enroll MFA — nudge (not block) so the desktop
        // client can prompt them, mirroring /login's flag.
        mfaEnrollmentRequired: !user.mfaEnabledAt && isSuperAdmin(user.email),
        // First-run kill switch for the preselect-role onboarding. The host-token
        // feature-flag relay can't reach a machine before activation, so first-run
        // behavior is gated here instead. Default OFF ⇒ desktop shows today's manual
        // 3-card chooser. Flip the env var to enable office-wide once dogfooded.
        // ponytail: single global env flag, not per-office. Add per-office gating
        // only if a staged rollout is actually needed.
        preselectEnabled: process.env.PORTAL_DESKTOP_PRESELECT_ROLE === "true",
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  // POST /portal/api/auth/signup-and-checkout
  const signupAndCheckoutSchema = z.object({
    email: z.string().email("Invalid email"),
    // Complexity is enforced separately via validatePasswordComplexity —
    // see the /signup-and-checkout handler — to match v1's password policy.
    password: z.string(),
    firstName: z.string().min(1, "First name is required"),
    lastName: z.string().min(1, "Last name is required"),
    practiceName: z.string().min(1, "Practice name is required"),
    address: z.string().min(1, "Address is required"),
    phone: z.string().min(10, "Phone number is required"),
  });

  router.post("/signup-and-checkout", async (req, res) => {
    try {
      const data = signupAndCheckoutSchema.parse(req.body);
      const normalizedEmail = normalizeEmail(data.email);

      const passwordValidation = validatePasswordComplexity(data.password);
      if (!passwordValidation.valid) {
        return res.status(400).json({
          error: "Password does not meet complexity requirements",
          details: passwordValidation.errors,
        });
      }

      const existing = await db.select().from(portalUsers).where(eq(portalUsers.email, normalizedEmail)).limit(1);
      if (existing.length > 0) {
        return res.status(400).json({ error: "Email already registered" });
      }

      const passwordHash = await hashPassword(data.password);

      const verificationToken = randomBytes(32).toString("base64url");
      const verificationTokenHash = createHash("sha256").update(verificationToken).digest("hex");
      const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const result = await db.transaction(async (tx) => {
        const [user] = await tx.insert(portalUsers).values({
          email: normalizedEmail,
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          passwordHash,
          emailVerificationTokenHash: verificationTokenHash,
          emailVerificationExpiresAt: verificationExpiresAt,
        }).returning();

        const [office] = await tx.insert(portalOffices).values({
          name: data.practiceName,
          address: data.address,
          phone: data.phone,
          status: "ACTIVE",
          clientSlots: 1,
          tabletSlots: 0,
          monthlyPriceCents: calculateMonthlyPrice(1, 0),
        }).returning();

        await tx.insert(portalOfficeAdmins).values({
          officeId: office.id,
          userId: user.id,
          role: "owner",
        });

        return { user, office };
      });

      // Regenerate session to prevent session fixation (F-04)
      await new Promise<void>((resolve, reject) => {
        req.session.regenerate((err: any) => err ? reject(err) : resolve());
      });
      req.session.portalUserId = result.user.id;
      await new Promise<void>((resolve, reject) => {
        req.session.save((err: any) => err ? reject(err) : resolve());
      });

      // Send verification email — fire-and-forget
      sendVerificationEmail(normalizedEmail, verificationToken, data.firstName.trim()).catch(() => {});

      // No payment at signup — 7-day free trial begins when Host activates.
      // User subscribes via the billing page during or after the trial.
      res.status(201).json({ checkoutUrl: null, officeId: result.office.id });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  // GET /portal/api/auth/signup-status?email=
  router.get("/signup-status", async (req, res) => {
    try {
      const email = z.string().email().parse(req.query.email);
      const normalizedEmail = normalizeEmail(email);

      const [user] = await db.select().from(portalUsers).where(eq(portalUsers.email, normalizedEmail)).limit(1);
      if (!user) {
        return res.json({ hasSubscription: false, officeStatus: null });
      }

      const [admin] = await db
        .select({ officeId: portalOfficeAdmins.officeId })
        .from(portalOfficeAdmins)
        .where(eq(portalOfficeAdmins.userId, user.id))
        .limit(1);

      if (!admin) {
        return res.json({ hasSubscription: false, officeStatus: null });
      }

      const [office] = await db
        .select({
          subscriptionStatus: portalOffices.subscriptionStatus,
          status: portalOffices.status,
        })
        .from(portalOffices)
        .where(eq(portalOffices.id, admin.officeId))
        .limit(1);

      const subStatus = office?.subscriptionStatus ?? null;
      const hasSubscription = subStatus === "active" || subStatus === "trialing";

      res.json({
        hasSubscription,
        officeStatus: office?.status ?? null,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid email parameter" });
      }
      res.status(500).json({ error: error.message });
    }
  });

  // POST /portal/api/auth/request-reset
  router.post("/request-reset", async (req, res) => {
    try {
      // Rate limit: 5 reset requests per IP per hour (F-26)
      if (await checkRateLimit(req.ip || "unknown", "portal-reset", 5, 3600)) {
        return res.status(429).json({ error: "Too many reset attempts. Please try again later." });
      }
      const { email } = z.object({ email: z.string().email() }).parse(req.body);
      const normalizedEmail = normalizeEmail(email);

      // Always return ok to prevent email enumeration
      const [user] = await db.select().from(portalUsers).where(eq(portalUsers.email, normalizedEmail)).limit(1);
      if (!user) {
        return res.json({ ok: true });
      }

      const token = randomBytes(32).toString("base64url");
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await db
        .update(portalUsers)
        .set({
          passwordResetTokenHash: tokenHash,
          passwordResetExpiresAt: expiresAt,
        })
        .where(eq(portalUsers.id, user.id));

      // Send reset email — fire-and-forget, always return ok to prevent email enumeration
      sendPasswordResetEmail(normalizedEmail, token, user.firstName).catch(() => {});

      res.json({ ok: true });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  // POST /portal/api/auth/reset-password
  const resetPasswordSchema = z.object({
    token: z.string().min(1, "Token is required"),
    // Complexity is enforced separately via validatePasswordComplexity —
    // see below — to match v1's password policy.
    newPassword: z.string(),
  });

  router.post("/reset-password", async (req, res) => {
    try {
      const data = resetPasswordSchema.parse(req.body);

      const passwordValidation = validatePasswordComplexity(data.newPassword);
      if (!passwordValidation.valid) {
        return res.status(400).json({
          error: "Password does not meet complexity requirements",
          details: passwordValidation.errors,
        });
      }

      const tokenHash = createHash("sha256").update(data.token).digest("hex");

      const [user] = await db
        .select()
        .from(portalUsers)
        .where(eq(portalUsers.passwordResetTokenHash, tokenHash))
        .limit(1);

      if (!user) {
        return res.status(400).json({ error: "Invalid or expired reset token" });
      }

      if (!user.passwordResetExpiresAt || user.passwordResetExpiresAt.getTime() < Date.now()) {
        return res.status(400).json({ error: "Invalid or expired reset token" });
      }

      const newPasswordHash = await hashPassword(data.newPassword);
      await db
        .update(portalUsers)
        .set({
          passwordHash: newPasswordHash,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
        })
        .where(eq(portalUsers.id, user.id));

      res.json({ ok: true });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}

/**
 * Verify a desktop token and return the userId if valid.
 * Exported for use by the issue-and-consume endpoint.
 */
export function verifyDesktopToken(token: string, secret: string): { userId: string; expiresAt: number } | null {
  try {
    const decoded = Buffer.from(token, "base64url").toString();
    const parts = decoded.split(":");
    if (parts.length !== 3) return null;

    const [userId, expiresAtStr, providedHmac] = parts;
    const payload = `${userId}:${expiresAtStr}`;
    const expectedHmac = createHmac("sha256", secret).update(payload).digest("base64url");

    if (providedHmac !== expectedHmac) return null;

    const expiresAt = parseInt(expiresAtStr, 10);
    if (isNaN(expiresAt) || Date.now() > expiresAt) return null;

    return { userId, expiresAt };
  } catch {
    return null;
  }
}
