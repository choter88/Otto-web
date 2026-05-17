-- Tracking-link privacy minimization. Reduces what the portal stores per
-- link to: opaque token, office_id (internal), expires_at, revoked_at,
-- audit timestamps, plus an append-only (status_enum, occurred_at) event
-- log and a job-id coverage join table (opaque desktop UUIDs).
--
-- This file documents the schema delta. The data-rewrite step (deriving
-- events from legacy jobs_snapshot history before dropping the column)
-- lives in `server/migration/cleanup-tracking-pii.ts` and supports
-- --dry-run. Run that script BEFORE the destructive ALTERs below.
--
-- Rollout order (see also the design doc):
--   1. Run `scripts/cleanup-tracking-pii.ts --dry-run`, review counts.
--   2. Run `scripts/cleanup-tracking-pii.ts` for real (writes events).
--   3. Apply the destructive ALTERs below via `drizzle-kit push`.
--
-- After this lands, the public endpoint returns only (status, label, at)
-- triples. Patient identity, office identity, ETA, notes, and order
-- details cannot leak via the portal.

-- New: append-only event log per link.
CREATE TABLE IF NOT EXISTS "tracking_link_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tracking_link_id" uuid NOT NULL REFERENCES "tracking_links"("id") ON DELETE CASCADE,
  "status" varchar(32) NOT NULL,
  "occurred_at" timestamp NOT NULL,
  "recorded_at" timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "tracking_link_events_link_idx"
  ON "tracking_link_events" ("tracking_link_id", "occurred_at");
CREATE UNIQUE INDEX IF NOT EXISTS "tracking_link_events_uniq"
  ON "tracking_link_events" ("tracking_link_id", "status", "occurred_at");

-- New: coverage join (which local job UUIDs a link covers). Job IDs are
-- opaque desktop-generated UUIDs — no patient data recoverable from the
-- portal alone. Kept for backward-compat with the desktop's existing
-- "find links covering these jobs" lookup.
CREATE TABLE IF NOT EXISTS "tracking_link_jobs" (
  "tracking_link_id" uuid NOT NULL REFERENCES "tracking_links"("id") ON DELETE CASCADE,
  "job_id" varchar(64) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "tracking_link_jobs_pk"
  ON "tracking_link_jobs" ("tracking_link_id", "job_id");
CREATE INDEX IF NOT EXISTS "tracking_link_jobs_job_idx"
  ON "tracking_link_jobs" ("job_id");

-- Drop the views audit table entirely. SHA256(IP) is reversible against
-- the IPv4 search space, and we shouldn't retain a per-link view audit
-- anyway. Replace with daily aggregate-only telemetry if needed later.
DROP TABLE IF EXISTS "tracking_link_views";

-- Drop the PHI-adjacent + order-detail columns. Run the cleanup script
-- before this so existing links don't lose their derivable history.
ALTER TABLE "tracking_links" DROP COLUMN IF EXISTS "jobs_snapshot";
ALTER TABLE "tracking_links" DROP COLUMN IF EXISTS "visible_statuses";
ALTER TABLE "tracking_links" DROP COLUMN IF EXISTS "status_catalog";
ALTER TABLE "tracking_links" DROP COLUMN IF EXISTS "custom_notes";
ALTER TABLE "tracking_links" DROP COLUMN IF EXISTS "notes";
ALTER TABLE "tracking_links" DROP COLUMN IF EXISTS "eta";
ALTER TABLE "tracking_links" DROP COLUMN IF EXISTS "view_count";
ALTER TABLE "tracking_links" DROP COLUMN IF EXISTS "last_viewed_at";

-- Purge per-tracking rate-limit log rows. These hold raw IPs; the new
-- rate-limit path hashes IPs for tracking endpoints, but historical rows
-- predate that change.
DELETE FROM "rate_limit_log"
  WHERE "endpoint" LIKE 'tracking-%' OR "endpoint" LIKE 'track-%';
