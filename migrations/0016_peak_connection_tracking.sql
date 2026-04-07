-- Track peak concurrent client/tablet connections per office per day
-- Used for slot optimization recommendations (60-day lookback)
ALTER TABLE "portal_office_daily_activity"
  ADD COLUMN IF NOT EXISTS "peak_client_count" integer NOT NULL DEFAULT 0;
ALTER TABLE "portal_office_daily_activity"
  ADD COLUMN IF NOT EXISTS "peak_tablet_count" integer NOT NULL DEFAULT 0;
