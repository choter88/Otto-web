import express, { type Request, Response, NextFunction } from "express";
import { createServer } from "http";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { logError } from "./error-logger";
import { mountPortalRoutes } from "./portal";
import { mountDownloadRoutes } from "./downloads";
import { cleanupRateLimitLog } from "./rate-limit";
import { pool } from "./db";
import { csrfMiddleware } from "./csrf";
// NOTIFICATION SYSTEM DISABLED TO REDUCE COSTS
// import { setupWebSocket } from "./websocket";
// import { startBackgroundJobs } from "./background-jobs";

const app = express();
const isProduction = process.env.NODE_ENV === "production";

// ── Security headers (F-03) ──
// CSP is only applied in production — Vite's HMR requires inline scripts in development.
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (isProduction) {
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; " +
      "script-src 'self' https://js.stripe.com; " +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "img-src 'self' data: https:; " +
      "font-src 'self' data: https://fonts.gstatic.com; " +
      "connect-src 'self' https://api.stripe.com https://fonts.googleapis.com wss:; " +
      "frame-src https://js.stripe.com https://hooks.stripe.com; " +
      "frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'; " +
      "upgrade-insecure-requests;"
    );
  }
  next();
});

// Health check endpoint for deployment infrastructure
app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

// The landing page lives at /portal. Redirect the bare root there.
// Done server-side (not a client <Redirect>) because "/" isn't a known SPA
// route, so the SPA catch-all would otherwise 404 the root before the client
// app ever loads. Registered before static/catch-all so it takes precedence.
// req.url.slice(1) preserves any query string (e.g. marketing UTMs).
app.get("/", (req, res) => res.redirect("/portal" + req.url.slice(1)));

// /portal/demo was removed (PR #17) — 301 old indexed links to the landing.
app.get("/portal/demo", (_req, res) => res.redirect(301, "/portal"));

declare module 'http' {
  interface IncomingMessage {
    rawBody: unknown
  }
}
// License check-in can include raw usage events (~1MB), so allow larger payloads
app.use("/license", express.json({
  limit: "2mb",
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.json({
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: false }));

// A4.1 — double-submit CSRF protection (server/csrf.ts). Mounted globally,
// after body parsing (so req.rawBody is already captured for the exempt
// Stripe webhook route) and before route registration (which happens async
// below). It exempts /license/v1/*, /api/track, and the Stripe webhook by
// path, so ordering relative to the v1/portal session middleware doesn't
// matter — this middleware never reads session state, only its own `csrf`
// cookie.
app.use(csrfMiddleware);

// Tracking-link paths are excluded from access-log content capture and
// from error-log request-body capture. The public /api/track/:token URL
// embeds an opaque-but-sensitive token in its path, and tracking
// payloads (legacy desktop sync) carry hostTokens and status data we
// don't want serialized to /tmp/error_log.json. We still log a
// path-redacted error line so abuse / outages stay visible.
function isTrackingPath(path: string): boolean {
  return path.startsWith("/api/track")
    || path.startsWith("/license/v1/tracking-links");
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api") || path.startsWith("/portal/api") || path.startsWith("/license/")) {
      const tracking = isTrackingPath(path);

      // Access log: for tracking paths log only method + redacted bucket
      // + status (no token in path, no body, no response payload).
      let logLine: string;
      if (tracking) {
        const bucket = path.startsWith("/api/track")
          ? "/api/track/:token"
          : "/license/v1/tracking-links/:redacted";
        logLine = `${req.method} ${bucket} ${res.statusCode} in ${duration}ms`;
      } else {
        logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
        // Response bodies never reach production logs: stdout is persisted to
        // Cloud Logging, and API payloads carry PHI once real data lands.
        if (capturedJsonResponse && process.env.NODE_ENV !== "production") {
          logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
        }
        if (logLine.length > 80) {
          logLine = logLine.slice(0, 79) + "…";
        }
      }
      log(logLine);

      // Error log: never include the request body for tracking routes,
      // and use a redacted path bucket so the token isn't persisted.
      if (res.statusCode >= 400) {
        const user = (req as any).user;
        logError({
          timestamp: new Date().toISOString(),
          method: req.method,
          path: tracking
            ? (path.startsWith("/api/track") ? "/api/track/:token" : "/license/v1/tracking-links/:redacted")
            : path,
          statusCode: res.statusCode,
          errorMessage: capturedJsonResponse?.message || capturedJsonResponse?.error || 'Unknown error',
          userId: tracking ? undefined : user?.id,
          officeId: tracking ? undefined : user?.officeId,
          requestBody: tracking || req.method === 'GET' || path.startsWith('/license/')
            ? undefined
            : sanitizeBody(req.body),
          duration,
        });
      }
    }
  });

  next();
});

// Sanitize request body to remove sensitive data before logging (deep redaction)
function sanitizeBody(body: any, depth = 0): any {
  if (!body || depth > 10) return undefined;
  if (typeof body !== 'object') return body;
  if (Array.isArray(body)) {
    return body.map(item => sanitizeBody(item, depth + 1));
  }
  
  const sensitiveKeys = ['password', 'token', 'secret', 'apikey', 'authorization', 'credentials', 'key', 'activationcode', 'claimcode'];
  const sanitized: any = {};
  
  for (const [key, value] of Object.entries(body)) {
    const lowerKey = key.toLowerCase();
    if (sensitiveKeys.some(sk => lowerKey.includes(sk))) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeBody(value, depth + 1);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

const port = parseInt(process.env.PORT || '5000', 10);
const host = process.env.HOST || "0.0.0.0";

// Create the HTTP server and start listening before route mounting completes so
// deployment health checks pass early. Note: the module-level DB pool in
// server/db.ts (top-level await, reached via the routes import) resolves before
// any of this file runs — a bad DB config fails fast, before we ever listen.
const httpServer = createServer(app);
httpServer.listen(port, host, () => {
  log(`serving on port ${port}`);
  console.log(`[startup] Server listening on ${host}:${port} — initializing routes...`);
});

// Cloud Run sends SIGTERM with a ~10s grace period on every deploy and
// scale-down. Default Node disposition is immediate exit, which aborts
// in-flight requests and abandons pooled Cloud SQL connections.
process.on("SIGTERM", () => {
  console.log("[shutdown] SIGTERM received — draining");
  httpServer.close(() => {
    pool.end().catch(() => {}).finally(() => process.exit(0));
  });
  // ponytail: force-exit before Cloud Run's 10s hard kill if a connection hangs
  setTimeout(() => process.exit(0), 8000).unref();
});

// Kill the process if full initialization takes too long (prevents silent hangs)
const STARTUP_TIMEOUT_MS = 60_000;
const startupTimer = setTimeout(() => {
  console.error("[startup] Initialization failed to complete within 60 seconds — exiting");
  process.exit(1);
}, STARTUP_TIMEOUT_MS);
startupTimer.unref();

(async () => {
  try {
    console.log("[startup] Mounting routes...");
    mountDownloadRoutes(app);
    mountPortalRoutes(app);
    const { sessionMiddleware: _sessionMiddleware } = registerRoutes(app, httpServer);

    // NOTIFICATION SYSTEM DISABLED TO REDUCE COSTS
    // setupWebSocket(httpServer, sessionMiddleware);

    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
      const status = err.status || err.statusCode || 500;
      const message = err.message || "Internal Server Error";
      res.status(status).json({ message });
      throw err;
    });

    // importantly only setup vite in development and after
    // setting up all the other routes so the catch-all route
    // doesn't interfere with the other routes
    if (app.get("env") === "development") {
      await setupVite(app, httpServer);
    } else {
      serveStatic(app);
    }

    // Clean up stale rate limit records on startup and every hour
    cleanupRateLimitLog().catch(() => {});
    const rateLimitCleanupTimer = setInterval(() => cleanupRateLimitLog().catch(() => {}), 60 * 60 * 1000);
    if (typeof rateLimitCleanupTimer.unref === "function") rateLimitCleanupTimer.unref();

    clearTimeout(startupTimer);
    console.log("[startup] Initialization complete");
  } catch (err) {
    console.error("[startup] Fatal error during initialization:", err);
    process.exit(1);
  }
})();
