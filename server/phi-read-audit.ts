import type { Request } from "express";

// PHI access logging for HIPAA 164.312(b) audit controls.
//
// Every route that reads or writes PHI (patient jobs, comments, office-wide
// exports, etc.) must call logPhiAccess so the access is recorded in the
// `phi_access_logs` table. This module is intentionally free of any
// top-level import of `./storage` (which transitively opens a live DB
// connection via `./db` at module load) so that `PHI_AUDITED_ROUTES` and
// `buildPhiDetails` stay importable/testable without a database.

export type PhiAccessAction = "view" | "create" | "update" | "delete" | "export";

export type PhiEntityType =
  | "job"
  | "comment"
  | "archived_job"
  | "patient_list"
  | "office_snapshot";

/**
 * Pure helper that builds the `details` jsonb payload stored alongside every
 * PHI access log row. Automatically stamps the acting user's role and a
 * success outcome so every log entry carries that context without each call
 * site having to remember to add it.
 */
export function buildPhiDetails(
  req: Request,
  details?: Record<string, any>,
): Record<string, any> {
  const role = (req.user as any)?.role;
  return { role, outcome: "success", ...details };
}

/**
 * Records a PHI access event. Never throws — a logging failure must not
 * break the request that triggered it.
 */
export async function logPhiAccess(
  req: Request,
  action: PhiAccessAction,
  entityType: PhiEntityType,
  entityId: string,
  orderId?: string,
  details?: Record<string, any>,
) {
  if (!req.user) return;

  try {
    const ipAddress =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
      req.ip ||
      "unknown";
    const userAgent = req.headers["user-agent"] || "unknown";

    // Dynamically imported so importing this module never requires a live
    // DATABASE_URL — only actually calling logPhiAccess does.
    const { storage } = await import("./storage");

    await storage.createPhiAccessLog({
      userId: (req.user as any).id,
      officeId: (req.user as any).officeId || null,
      action,
      entityType,
      entityId,
      orderId: orderId || null,
      ipAddress,
      userAgent,
      details: buildPhiDetails(req, details),
    });
  } catch (error) {
    console.error("Failed to log PHI access:", error);
    // Don't throw - logging failure shouldn't break the request
  }
}

/**
 * Declarative coverage record: every route path that logs PHI access via
 * `logPhiAccess` (directly, or — for the export snapshot — as part of the
 * same audit trail). Kept in sync by phi-read-audit.test.ts so a future PHI
 * route added without a logPhiAccess call is caught by a failing assertion
 * rather than a silent gap.
 */
export const PHI_AUDITED_ROUTES: string[] = [
  // Pre-existing coverage (jobs, archived jobs, comments CRUD)
  "/api/jobs",
  "/api/jobs/:id",
  "/api/jobs/archived",
  "/api/jobs/:jobId/comments",
  "/api/jobs/comments/:id",

  // Newly covered PHI-bearing reads (server/routes.ts)
  "/api/jobs/overdue",
  "/api/jobs/flagged",
  "/api/jobs/:jobId/flagged-by",
  "/api/jobs/check-tray-number",
  "/api/jobs/unread-comments",
  "/api/jobs/comment-counts",
  "/api/jobs/:jobId/summary",
  "/api/notifications",
  "/api/admin/activity",

  // Full-office PHI export (server/migration/export-snapshot.ts)
  "/api/migration/export-snapshot",
];
