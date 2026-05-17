import { and, eq, gte, lt } from "drizzle-orm";
import { createHash } from "crypto";
import { db } from "./db";
import { rateLimitLog } from "@shared/schema";
import { sql } from "drizzle-orm";

/**
 * One-way hashed bucket for use as a rate-limit key on routes that touch
 * the patient tracking surface. SHA256(IP+pepper), truncated to 12 hex
 * chars (~48 bits) so we keep enough cardinality to distinguish real
 * clients while not retaining a reversible IP. The pepper is per-process
 * (regenerated on restart) so even the truncated hash can't be
 * rainbow-tabled against the IPv4 space across deploys.
 */
const RATE_LIMIT_IP_PEPPER = createHash("sha256")
  .update(String(process.pid))
  .update(String(Date.now()))
  .update(process.env.HOSTNAME || "")
  .digest();

export function hashIpForRateLimit(ip: string | undefined | null): string {
  const raw = (ip || "unknown").toString();
  return createHash("sha256")
    .update(RATE_LIMIT_IP_PEPPER)
    .update(raw)
    .digest("hex")
    .slice(0, 12);
}

/**
 * Database-backed rate limiter. Returns true if the request should be blocked.
 *
 * Uses a fixed-window approach: each (ip, endpoint) pair gets a row per window.
 * The window is aligned to `windowSeconds`-sized intervals.
 */
export async function checkRateLimit(
  ip: string,
  endpoint: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<boolean> {
  const now = new Date();
  const windowMs = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);

  // Try to increment existing row for this window
  const [updated] = await db
    .update(rateLimitLog)
    .set({ requestCount: sql`${rateLimitLog.requestCount} + 1` })
    .where(
      and(
        eq(rateLimitLog.ip, ip),
        eq(rateLimitLog.endpoint, endpoint),
        eq(rateLimitLog.windowStart, windowStart),
      ),
    )
    .returning({ requestCount: rateLimitLog.requestCount });

  if (updated) {
    return updated.requestCount > maxRequests;
  }

  // No existing row — insert a new one
  try {
    await db.insert(rateLimitLog).values({
      ip,
      endpoint,
      windowStart,
      requestCount: 1,
    });
  } catch (err: any) {
    // If a race causes a duplicate, just re-read
    if (err?.code === "23505") {
      const [existing] = await db
        .update(rateLimitLog)
        .set({ requestCount: sql`${rateLimitLog.requestCount} + 1` })
        .where(
          and(
            eq(rateLimitLog.ip, ip),
            eq(rateLimitLog.endpoint, endpoint),
            eq(rateLimitLog.windowStart, windowStart),
          ),
        )
        .returning({ requestCount: rateLimitLog.requestCount });
      return existing ? existing.requestCount > maxRequests : false;
    }
    throw err;
  }

  return false; // first request in window
}

/**
 * Delete rate limit records older than 1 hour.
 */
export async function cleanupRateLimitLog(): Promise<void> {
  const cutoff = new Date(Date.now() - 60 * 60 * 1000);
  await db.delete(rateLimitLog).where(lt(rateLimitLog.windowStart, cutoff));
}
