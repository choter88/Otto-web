import { randomBytes, timingSafeEqual } from "crypto";
import type { RequestHandler } from "express";

// A4.1 — hand-rolled double-submit-cookie CSRF protection. No new dependency:
// we read the raw `Cookie` header ourselves (the app has no cookie-parser
// middleware) and set the token via Express's built-in res.cookie().
//
// Pattern: on a safe request we hand the browser a random token in a
// non-httpOnly cookie. On an unsafe request the SPA must echo that same
// token back in the x-csrf-token header. A cross-site form/script can make
// the browser send the cookie automatically, but it cannot read the cookie
// to also set the header (same-origin policy) — so the two won't match.

export const CSRF_COOKIE_NAME = "csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

// Path prefixes/exact routes that are exempt from CSRF checks entirely,
// because they authenticate some other way:
//  - /license/v1/*            — host-token-authenticated (token in body)
//  - /api/track (+ /api/track/*) — public, unauthenticated patient lookup
//  - /portal/api/webhooks/stripe — Stripe-signature-authenticated over a raw body
//
// A4 regression fix — the otto-job-tracker Desktop app (Electron, Node
// `http.request`/`fetch` with no cookie jar) calls these three endpoints
// machine-to-machine, authenticating via a body credential (email/password,
// invite code) or an `Authorization: Bearer <desktop-token>` header — never
// the portal session cookie. The double-submit CSRF cookie is never present
// on these requests, so without this exemption every desktop Host
// activation, portal sign-in, and invite validation 403s. CSRF protects
// cookie-authenticated browser requests; it protects these zero, so
// exempting them costs nothing. Cookie-session-authenticated desktop-facing
// routes (e.g. /portal/api/desktop/claims, /portal/api/desktop/host-replace
// — browser dashboard flows gated by portalAuthMiddleware) intentionally
// stay CSRF-protected and are NOT in this list.
//  - /portal/api/auth/desktop-token   — email+password in body (server/portal/auth.ts)
//  - /portal/api/desktop/activate     — Authorization: Bearer <desktop-token> (server/portal/desktop.ts)
//  - /portal/api/invite-codes/validate — invite code in body, public+rate-limited (server/portal/invite-codes.ts)
//
// A4 follow-up (backward compat) — old field-deployed Desktop builds may
// still call the legacy claim-code flow instead of /activate. Verified in
// server/portal/desktop.ts that none of these three handlers read
// req.session/req.cookies or run behind portalAuthMiddleware; each is
// authenticated by a body claim code or an Authorization: Bearer
// <desktop-token>, never the portal session cookie:
//  - /portal/api/desktop/claims/verify         — claimCode in body (public, rate-limited)
//  - /portal/api/desktop/claims/consume        — claimCode in body (public, rate-limited)
//  - /portal/api/desktop/claims/issue-and-consume — Authorization: Bearer <desktop-token>
// These are exact-path (not prefix) exemptions so the sibling
// cookie-session-authed routes on the same router — the bare
// POST /portal/api/desktop/claims (browser dashboard issues claim codes)
// and POST /portal/api/desktop/host-replace — are NOT matched and stay
// CSRF-protected.
//
// A4 follow-up 2 — the /portal/api/desktop/claims/consume exemption above
// only covers the alias router (createPortalDesktopRouter, mounted at
// /portal/api/desktop). The CANONICAL machine endpoints live on a second,
// separately-mounted router — createDesktopConsumeRouter(), mounted at
// app.use("/api/desktop", ...) in server/portal/index.ts — which the
// desktop-claims integration test (server/portal/desktop-claims.integration.test.ts)
// treats as canonical and the alias as back-compat. Verified in
// server/portal/desktop.ts that both handlers on that router read only
// req.body (zod-parsed claim code), never req.session/req.cookies, and are
// registered with no portalAuthMiddleware:
//  - /api/desktop/claims/consume  — consumeClaimHandler (same handler the
//    alias above already exempts; claimCode in body, public+rate-limited)
//  - /api/desktop/claims/validate — validateClaimHandler (claimCode in
//    body, public+rate-limited; distinct from /portal/api/desktop/claims/verify)
export const CSRF_EXEMPT_PATHS: string[] = [
  "/license/v1/",
  "/api/track",
  "/portal/api/webhooks/stripe",
  "/portal/api/auth/desktop-token",
  "/portal/api/desktop/activate",
  "/portal/api/invite-codes/validate",
  "/portal/api/desktop/claims/verify",
  "/portal/api/desktop/claims/consume",
  "/portal/api/desktop/claims/issue-and-consume",
  "/api/desktop/claims/consume",
  "/api/desktop/claims/validate",
];

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isCsrfExemptPath(path: string): boolean {
  return CSRF_EXEMPT_PATHS.some((exempt) => {
    if (exempt.endsWith("/")) {
      return path.startsWith(exempt);
    }
    return path === exempt || path.startsWith(exempt + "/");
  });
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawValue = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

function safeTokensEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export const csrfMiddleware: RequestHandler = (req, res, next) => {
  if (isCsrfExemptPath(req.path)) {
    return next();
  }

  const cookies = parseCookieHeader(req.headers.cookie);
  const existingToken = cookies[CSRF_COOKIE_NAME];

  if (SAFE_METHODS.has(req.method)) {
    if (!existingToken) {
      const token = randomBytes(32).toString("hex");
      res.cookie(CSRF_COOKIE_NAME, token, {
        httpOnly: false, // the SPA must be able to read this to echo it back
        sameSite: "strict",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
    }
    return next();
  }

  const headerRaw = req.headers[CSRF_HEADER_NAME];
  const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;

  if (!existingToken || !headerToken || !safeTokensEqual(existingToken, headerToken)) {
    return res.status(403).json({ error: "Invalid CSRF token" });
  }

  return next();
};
