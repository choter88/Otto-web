-- Daily activity analytics from desktop hosts
CREATE TABLE IF NOT EXISTS "portal_office_daily_activity" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "office_id" uuid NOT NULL REFERENCES "portal_offices"("id") ON DELETE CASCADE,
  "host_id" uuid REFERENCES "portal_hosts"("id") ON DELETE SET NULL,
  "date" varchar(10) NOT NULL,
  "action_counts" jsonb NOT NULL DEFAULT '{}',
  "active_user_count" integer NOT NULL DEFAULT 0,
  "session_count" integer NOT NULL DEFAULT 0,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "portal_office_daily_activity_office_date_idx" ON "portal_office_daily_activity" ("office_id", "date");
