import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express, Request, Response, NextFunction } from "express";
import session from "express-session";
import { storage } from "./storage";
import { User as SelectUser } from "@shared/schema";
import { sanitizeUser } from "./sanitize-user";
import { sessionCookieOpts } from "./session-config";
import { hashSecret, verifySecret } from "./secret-hash";
import { checkRateLimit, hashIpForRateLimit } from "./rate-limit";

declare global {
  namespace Express {
    interface User extends SelectUser {}
  }
}

// HIPAA-compliant password complexity requirements — moved to
// server/password-policy.ts so it can be shared without importing this
// whole auth module (which wires up passport/session setup as a
// side-effect-heavy `setupAuth` call). Re-exported here so existing v1
// imports of `validatePasswordComplexity` from "./auth" keep working.
import { validatePasswordComplexity } from "./password-policy";
export { validatePasswordComplexity };

/**
 * Rate limit for POST /api/login: 10 attempts per IP per 15 minutes.
 * Mirrors the portal's login rate limit (server/portal/auth.ts).
 */
async function loginRateLimit(req: Request, res: Response, next: NextFunction) {
  try {
    if (await checkRateLimit(hashIpForRateLimit(req.ip), "v1-login", 10, 900)) {
      return res.status(429).json({ error: "Too many login attempts. Please try again later." });
    }
  } catch (err) {
    // Fail open: a rate-limit-store hiccup must not lock out all logins.
    // The credential check + lockout downstream still protect this endpoint.
    console.error("checkRateLimit failed for v1-login:", err);
  }
  next();
}

async function hashPassword(password: string) {
  return hashSecret(password);
}

async function comparePasswords(supplied: string, stored: string) {
  return verifySecret(supplied, stored);
}

export function setupAuth(app: Express) {
  // HIPAA-compliant session timeout: 15 minutes of inactivity
  const SESSION_TIMEOUT_MS = 1000 * 60 * 15; // 15 minutes

  const sessionSettings: session.SessionOptions = {
    secret: process.env.SESSION_SECRET!,
    resave: false, // Rolling sessions handle expiry extension
    saveUninitialized: false,
    store: storage.sessionStore,
    rolling: true, // Reset session expiry on every request (activity extends session)
    cookie: sessionCookieOpts(SESSION_TIMEOUT_MS),
  };

  const sessionMiddleware = session(sessionSettings);

  app.set("trust proxy", 1);
  app.use(sessionMiddleware);
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy({ usernameField: 'email' }, async (email, password, done) => {
      const user = await storage.getUserByEmail(email);
      if (!user || !(await comparePasswords(password, user.password))) {
        return done(null, false);
      }

      if (!user.password.startsWith("v2:")) {
        try {
          const upgraded = await hashSecret(password);
          await storage.updateUser(user.id, { password: upgraded });
        } catch (err) {
          console.error(`Failed to upgrade password hash for user ${user.id}:`, err);
        }
      }

      return done(null, user);
    }),
  );

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id: string, done) => {
    try {
      const user = await storage.getUser(id);
      if (!user) {
        console.error(`Failed to deserialize user: No user found for id ${id}`);
        return done(null, false);
      }
      done(null, user);
    } catch (error) {
      console.error(`Error deserializing user ${id}:`, error);
      done(error);
    }
  });

  app.post("/api/register", async (req, res, next) => {
    // Rate limit: 5 registration attempts per IP per hour.
    try {
      if (await checkRateLimit(hashIpForRateLimit(req.ip), "v1-register", 5, 3600)) {
        return res.status(429).json({ error: "Too many registration attempts. Please try again later." });
      }
    } catch (err) {
      // Fail open: a rate-limit-store hiccup must not block registration.
      console.error("checkRateLimit failed for v1-register:", err);
    }

    const { inviteToken, ...userData } = req.body;

    // Validate password complexity
    const passwordValidation = validatePasswordComplexity(userData.password);
    if (!passwordValidation.valid) {
      return res.status(400).json({ 
        error: "Password does not meet complexity requirements",
        details: passwordValidation.errors 
      });
    }
    
    const existingUser = await storage.getUserByEmail(userData.email);
    if (existingUser) {
      return res.status(400).send("Email already exists");
    }

    let invitation = null;
    let userOfficeId = null;
    let userRole: string | undefined = undefined;

    if (inviteToken) {
      invitation = await storage.getInvitationByToken(inviteToken);
      
      if (!invitation) {
        return res.status(400).send("Invalid invitation");
      }
      
      if (invitation.status !== 'pending') {
        return res.status(400).send("Invitation already used");
      }
      
      if (new Date(invitation.expiresAt) < new Date()) {
        return res.status(400).send("Invitation expired");
      }
      
      if (invitation.email.toLowerCase() !== userData.email.toLowerCase()) {
        return res.status(400).send("Email does not match invitation");
      }

      userOfficeId = invitation.officeId;
      userRole = invitation.role;
    }

    const user = await storage.createUser({
      ...userData,
      firstName: userData.firstName || userData.username || "User",
      lastName: userData.lastName || "",
      password: await hashPassword(userData.password),
      officeId: userOfficeId,
      role: userRole,
    });

    if (invitation) {
      await storage.acceptInvitation(inviteToken, user.id);
    }

    req.login(user, (err) => {
      if (err) return next(err);
      res.status(201).json(sanitizeUser(user));
    });
  });

  app.post("/api/login", loginRateLimit, passport.authenticate("local"), (req, res) => {
    res.status(200).json(sanitizeUser(req.user!));
  });

  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      res.sendStatus(200);
    });
  });

  app.get("/api/user", (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    res.json(sanitizeUser(req.user!));
  });

  return sessionMiddleware;
}
