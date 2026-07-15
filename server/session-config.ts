import { CookieOptions } from "express-session";

export function sessionCookieOpts(maxAgeMs: number): CookieOptions {
  return {
    httpOnly: true,
    maxAge: maxAgeMs,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
  };
}
