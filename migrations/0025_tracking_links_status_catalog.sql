-- Office status configuration (id + label) propagated from the desktop so
-- the patient page can render office-custom status IDs sensibly. Static
-- patient-facing labels still win for standard IDs (job_created, ordered,
-- in_progress, ready_for_pickup, etc.) — the catalog is the fallback for
-- IDs we don't have a built-in label for.
ALTER TABLE "tracking_links"
  ADD COLUMN IF NOT EXISTS "status_catalog" jsonb DEFAULT '[]' NOT NULL;
