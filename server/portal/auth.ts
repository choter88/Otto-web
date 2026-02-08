import { Router } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { z } from "zod";
import { db } from "../db";
import { portalUsers, portalOfficeAdmins, portalOffices, portalActivationCodes, portalHosts } from "@shared/schema";
import { eq, and, isNull } from "drizzle-orm";
import { storage } from "../storage";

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

declare module "express-session" {
  interface SessionData {
    portalUserId?: string;
  }
}

export function portalAuthMiddleware(req: any, res: any, next: any) {
  if (!req.session?.portalUserId) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  next();
}

export function createPortalAuthRouter(): Router {
  const router = Router();

  router.post("/signup", async (req, res) => {
    try {
      const data = signupSchema.parse(req.body);

      const existing = await db.select().from(portalUsers).where(eq(portalUsers.email, data.email.toLowerCase())).limit(1);
      if (existing.length > 0) {
        return res.status(400).json({ error: "Email already registered" });
      }

      const passwordHash = await hashPassword(data.password);
      const [user] = await db.insert(portalUsers).values({
        email: data.email.toLowerCase(),
        passwordHash,
      }).returning();

      req.session.portalUserId = user.id;
      res.status(201).json({ id: user.id, email: user.email });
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

      const [user] = await db.select().from(portalUsers).where(eq(portalUsers.email, data.email.toLowerCase())).limit(1);
      if (!user || !(await comparePasswords(data.password, user.passwordHash))) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      req.session.portalUserId = user.id;
      res.json({ id: user.id, email: user.email });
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
    res.json({ id: user.id, email: user.email });
  });

  return router;
}
