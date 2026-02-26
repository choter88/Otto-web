import { Router } from "express";
import session from "express-session";
import { createPortalAuthRouter } from "./auth";
import { createPortalOfficesRouter } from "./offices";
import { createDesktopConsumeRouter, createPortalDesktopRouter } from "./desktop";
import { createLicensingRouter } from "./licensing";
import { storage } from "../storage";

export function mountPortalRoutes(app: any) {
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

  app.use("/portal/api", portalApiRouter);
  app.use("/api/desktop", createDesktopConsumeRouter());
  app.use("/license/v1", createLicensingRouter());
}
