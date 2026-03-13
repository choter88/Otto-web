import { Router } from "express";
import session from "express-session";
import { createPortalAuthRouter } from "./auth";
import { createPortalOfficesRouter } from "./offices";
import { createDesktopConsumeRouter, createPortalDesktopRouter } from "./desktop";
import { createLicensingRouter } from "./licensing";
import { createBillingRouter, createStripeWebhookRouter } from "./billing";
import { createInviteCodesRouter, createInviteCodeValidationRouter } from "./invite-codes";
import { storage } from "../storage";

export function mountPortalRoutes(app: any) {
  // Stripe webhook must be mounted BEFORE body parsing — it needs raw body for signature verification
  app.use("/portal/api/webhooks", createStripeWebhookRouter());

  const portalSession = session({
    secret: process.env.SESSION_SECRET || "portal-fallback-secret",
    resave: true,
    saveUninitialized: false,
    store: storage.sessionStore,
    name: "portal.sid",
    rolling: true,
    cookie: {
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24,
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
  portalApiRouter.use("/invite-codes", createInviteCodeValidationRouter());

  app.use("/portal/api", portalApiRouter);
  app.use("/api/desktop", createDesktopConsumeRouter());
  app.use("/license/v1", createLicensingRouter());
}
