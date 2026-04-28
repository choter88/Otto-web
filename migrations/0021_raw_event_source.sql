-- Add `source` to portal_office_raw_events so super-admin can break out
-- tablet activity from desktop activity. Existing rows backfill to 'app'
-- (everything pre-tablet-tracking came from the desktop UI). Hosts running
-- the older client send no source field; the check-in zod default keeps
-- those rows tagged 'app' too.
ALTER TABLE "portal_office_raw_events"
  ADD COLUMN "source" varchar(10) NOT NULL DEFAULT 'app';

CREATE INDEX "portal_office_raw_events_office_source_occurred_idx"
  ON "portal_office_raw_events" ("office_id", "source", "occurred_at");
