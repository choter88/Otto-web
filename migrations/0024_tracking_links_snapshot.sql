-- Snapshot rebuild: the desktop, not otto-web, holds the production job
-- data. Drop the join table that FK'd into the legacy `jobs` table and
-- store per-job state inline as JSONB on the tracking_links row.

DROP TABLE IF EXISTS "tracking_link_jobs";

ALTER TABLE "tracking_links"
  ADD COLUMN IF NOT EXISTS "jobs_snapshot" jsonb DEFAULT '[]' NOT NULL;
