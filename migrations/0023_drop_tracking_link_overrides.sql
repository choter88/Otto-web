-- Safety net for environments that already applied the original 0022 with
-- the status_label_overrides column. Patient-facing labels are office-wide
-- (not per-link), so per-link overrides never had a real use case.
ALTER TABLE "tracking_links" DROP COLUMN IF EXISTS "status_label_overrides";
