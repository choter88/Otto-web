import { Router } from "express";
import session from "express-session";
import { createPortalAuthRouter } from "./auth";
import { createPortalOfficesRouter } from "./offices";
import { createDesktopConsumeRouter, createPortalDesktopRouter } from "./desktop";
import { createLicensingRouter } from "./licensing";
import { createBillingRouter, createStripeWebhookRouter } from "./billing";
import { createInviteCodesRouter, createInviteCodeValidationRouter } from "./invite-codes";
import { createSuperAdminRouter } from "./super-admin";
import { createSeatsRouter } from "./seats";
import { createTrackingLinksRouter, createPublicTrackRouter } from "./tracking-links";
import { createFeatureFlagsRouter } from "./feature-flags";
import { createClientRecoveryRouter } from "./client-recovery";
import { storage } from "../storage";

export function mountPortalRoutes(app: any) {
  // Stripe webhook must be mounted BEFORE body parsing — it needs raw body for signature verification
  app.use("/portal/api/webhooks", createStripeWebhookRouter());

  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    if (process.env.REPLIT_DEPLOYMENT === "1" || process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set in production — sessions are not secure without it");
    }
    console.warn("WARNING: SESSION_SECRET not set — using insecure fallback for development only");
  }

  const portalSession = session({
    secret: sessionSecret || "portal-dev-fallback-not-for-production",
    resave: false,
    saveUninitialized: false,
    store: storage.sessionStore,
    name: "portal.sid",
    rolling: true,
    cookie: {
      httpOnly: true,
      maxAge: 1000 * 60 * 60,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/portal",
    },
  });

  const portalApiRouter = Router();
  portalApiRouter.use(portalSession);
  portalApiRouter.use("/auth", createPortalAuthRouter());
  portalApiRouter.use("/offices", createPortalOfficesRouter());
  portalApiRouter.use("/desktop", createPortalDesktopRouter());
  portalApiRouter.use("/billing", createBillingRouter());
  portalApiRouter.use("/offices", createInviteCodesRouter());
  portalApiRouter.use("/offices", createSeatsRouter());
  portalApiRouter.use("/invite-codes", createInviteCodeValidationRouter());
  portalApiRouter.use("/super-admin", createSuperAdminRouter());

  app.use("/portal/api", portalApiRouter);
  app.use("/api/desktop", createDesktopConsumeRouter());
  app.use("/license/v1", createLicensingRouter());
  // Host-token-authenticated tracking-link CRUD lives next to /license/v1 since
  // it shares the same auth model (hostToken in body).
  app.use("/license/v1/tracking-links", createTrackingLinksRouter());
  // Public, unauthenticated patient lookup. No session, no PHI returned.
  app.use("/api/track", createPublicTrackRouter());
  // Server-side feature flag check for the desktop spotlight system —
  // host-token-authed, returns the enabled-feature ids for this office.
  app.use("/license/v1/feature-flags", createFeatureFlagsRouter());
  // Client-recovery: issuance + lookup + revocation. Issue and revoke
  // are host-token-authed; lookup is public (recovery token IS the
  // credential) so a stranded Client can recover without staff login.
  app.use("/license/v1/client-recovery", createClientRecoveryRouter());
}
