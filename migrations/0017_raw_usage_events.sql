-- Raw usage events from desktop apps for deep behavioral analytics
-- Events are hashed (userId → userIdHash) for privacy; retained 30 days on portal
CREATE TABLE IF NOT EXISTS "portal_office_raw_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "office_id" uuid NOT NULL REFERENCES "portal_offices"("id") ON DELETE CASCADE,
  "host_id" uuid REFERENCES "portal_hosts"("id") ON DELETE SET NULL,
  "user_id_hash" varchar(64) NOT NULL,
  "event_type" varchar(50) NOT NULL,
  "metadata" jsonb NOT NULL DEFAULT '{}',
  "occurred_at" timestamp NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX "portal_office_raw_events_office_occurred_idx"
  ON "portal_office_raw_events" ("office_id", "occurred_at");
CREATE INDEX "portal_office_raw_events_office_event_type_idx"
  ON "portal_office_raw_events" ("office_id", "event_type");
