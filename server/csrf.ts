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
export const CSRF_EXEMPT_PATHS: string[] = [
  "/license/v1/",
  "/api/track",
  "/portal/api/webhooks/stripe",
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
