import { Router } from "express";
import { scrypt, randomBytes, timingSafeEqual, createHmac } from "crypto";
import { promisify } from "util";
import { z } from "zod";
import { db } from "../db";
import { portalAccessRequests, portalHosts, portalOfficeAdmins, portalOffices, portalUsers } from "@shared/schema";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";

const scryptAsync = promisify(scrypt);

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function comparePasswords(supplied: string, stored: string) {
  const [hashed, salt] = stored.split(".");
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

const signupSchema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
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

const desktopTokenRateLimitMap = new Map<string, { count: number; resetAt: number }>();

function isDesktopTokenRateLimited(email: string): boolean {
  const now = Date.now();
  const entry = desktopTokenRateLimitMap.get(email);
  if (!entry || now > entry.resetAt) {
    desktopTokenRateLimitMap.set(email, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return false;
  }
  entry.count++;
  return entry.count > 5;
}

const desktopTokenRateLimitCleanupTimer = setInterval(() => {
  const now = Date.now();
  desktopTokenRateLimitMap.forEach((entry, key) => {
    if (now > entry.resetAt) desktopTokenRateLimitMap.delete(key);
  });
}, 60_000);

if (typeof desktopTokenRateLimitCleanupTimer.unref === "function") {
  desktopTokenRateLimitCleanupTimer.unref();
}

declare module "express-session" {
  interface SessionData {
    portalUserId?: string;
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
      const data = signupSchema.parse(req.body);
      const normalizedEmail = normalizeEmail(data.email);

      const existing = await db.select().from(portalUsers).where(eq(portalUsers.email, normalizedEmail)).limit(1);
      if (existing.length > 0) {
        return res.status(400).json({ error: "Email already registered" });
      }

      const passwordHash = await hashPassword(data.password);
      const [user] = await db.insert(portalUsers).values({
        email: normalizedEmail,
        passwordHash,
      }).returning();

      req.session.portalUserId = user.id;
      const canApproveAccess = await canManagePortalAccess(user.id, user.email);
      res.status(201).json({
        id: user.id,
        email: user.email,
        canApproveAccess,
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
      const data = loginSchema.parse(req.body);

      const [user] = await db.select().from(portalUsers).where(eq(portalUsers.email, normalizeEmail(data.email))).limit(1);
      if (!user || !(await comparePasswords(data.password, user.passwordHash))) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      const canApproveAccess = await canManagePortalAccess(user.id, user.email);
      req.session.portalUserId = user.id;
      res.json({ id: user.id, email: user.email, canApproveAccess });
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
    res.json({ id: user.id, email: user.email, canApproveAccess });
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

      if (isDesktopTokenRateLimited(normalizedEmail)) {
        return res.status(429).json({ error: "Too many attempts. Please wait and try again." });
      }

      const [user] = await db.select().from(portalUsers).where(eq(portalUsers.email, normalizedEmail)).limit(1);
      if (!user || !(await comparePasswords(data.password, user.passwordHash))) {
        return res.status(401).json({ error: "Invalid email or password" });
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
        user: { id: user.id, email: user.email },
        offices,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
