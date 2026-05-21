-- Adds the per-status synonym-choice column on portal_offices that
-- shipped in commit d393028 ("Tracking links: per-status synonym
-- choice (finite vocabulary, no free text)").
--
-- The column was added in shared/schema.ts at that time but no
-- corresponding numbered SQL migration was created, so production
-- DBs are missing it. Any `SELECT * FROM portal_offices` now
-- references a column the DB doesn't have, which 500s the
-- /portal/api/offices and /portal/api/super-admin/offices/:id
-- endpoints among others.
--
-- Shape: a small integer-per-status map (e.g. {"in_progress": 1,
-- "ready_for_pickup": 0, ...}) picked by the office in Settings →
-- Tracking Links. Defaults to {} so existing offices fall back to
-- the canonical (index-0) labels for every status.

ALTER TABLE "portal_offices"
  ADD COLUMN IF NOT EXISTS "tracking_label_choices" jsonb NOT NULL DEFAULT '{}'::jsonb;
