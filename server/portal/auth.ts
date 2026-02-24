import { Router } from "express";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { z } from "zod";
import { db } from "../db";
import { portalAccessRequests, portalOfficeAdmins, portalUsers } from "@shared/schema";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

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

const ACCESS_PENDING = "pending";
const ACCESS_APPROVED = "approved";
const ACCESS_REJECTED = "rejected";

type PortalAccessStatus = typeof ACCESS_PENDING | typeof ACCESS_APPROVED | typeof ACCESS_REJECTED;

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

async function getLatestPortalAccessRequest(userId: string) {
  const [request] = await db
    .select()
    .from(portalAccessRequests)
    .where(eq(portalAccessRequests.userId, userId))
    .orderBy(desc(portalAccessRequests.requestedAt))
    .limit(1);

  return request ?? null;
}

async function resolvePortalAccessStatus(user: { id: string; email: string }): Promise<PortalAccessStatus> {
  if (isConfiguredApprover(user.email)) return ACCESS_APPROVED;

  const latestRequest = await getLatestPortalAccessRequest(user.id);
  if (latestRequest?.status === ACCESS_APPROVED) return ACCESS_APPROVED;
  if (latestRequest?.status === ACCESS_PENDING) return ACCESS_PENDING;
  if (latestRequest?.status === ACCESS_REJECTED) return ACCESS_REJECTED;

  // Legacy compatibility: existing office admins without access request records stay active.
  if (await hasOfficeAdminPrivileges(user.id)) return ACCESS_APPROVED;

  await db.insert(portalAccessRequests).values({
    userId: user.id,
    email: user.email,
    status: ACCESS_PENDING,
  });

  return ACCESS_PENDING;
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

    const accessStatus = await resolvePortalAccessStatus(user);
    if (accessStatus !== ACCESS_APPROVED) {
      req.session.portalUserId = undefined;
      return res.status(403).json({
        error: accessStatus === ACCESS_REJECTED
          ? "Portal access request was declined. Contact support."
          : "Portal access is pending approval.",
        code: accessStatus === ACCESS_REJECTED ? "ACCESS_REJECTED" : "PENDING_APPROVAL",
      });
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

      const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(portalUsers);
      const isFirstPortalUser = Number(count) === 0;
      const autoApprove = isFirstPortalUser || isConfiguredApprover(normalizedEmail);

      const passwordHash = await hashPassword(data.password);
      const [user] = await db.insert(portalUsers).values({
        email: normalizedEmail,
        passwordHash,
      }).returning();

      await db.insert(portalAccessRequests).values({
        userId: user.id,
        email: user.email,
        status: autoApprove ? ACCESS_APPROVED : ACCESS_PENDING,
        reviewedAt: autoApprove ? new Date() : null,
        reviewedByUserId: autoApprove ? user.id : null,
      });

      if (autoApprove) {
        req.session.portalUserId = user.id;
        const canApproveAccess = await canManagePortalAccess(user.id, user.email);
        return res.status(201).json({
          id: user.id,
          email: user.email,
          canApproveAccess,
          pendingApproval: false,
        });
      }

      res.status(202).json({
        pendingApproval: true,
        message: "Thanks. Your request has been submitted for manual approval.",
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

      const accessStatus = await resolvePortalAccessStatus(user);
      if (accessStatus !== ACCESS_APPROVED) {
        return res.status(403).json({
          error: accessStatus === ACCESS_REJECTED
            ? "Portal access request was declined. Contact support."
            : "Your request is pending approval. We’ll unlock access after review.",
          code: accessStatus === ACCESS_REJECTED ? "ACCESS_REJECTED" : "PENDING_APPROVAL",
        });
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

    const accessStatus = await resolvePortalAccessStatus(user);
    if (accessStatus !== ACCESS_APPROVED) {
      req.session.portalUserId = undefined;
      return res.status(401).json({ error: "Portal access is pending approval" });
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
      .where(eq(portalAccessRequests.status, ACCESS_PENDING))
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

    if (accessRequest.status !== ACCESS_PENDING) {
      return res.status(400).json({ error: "Access request has already been reviewed" });
    }

    const [updated] = await db
      .update(portalAccessRequests)
      .set({
        status: ACCESS_APPROVED,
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

  return router;
}
