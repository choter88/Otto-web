CREATE TABLE IF NOT EXISTS "tracking_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "token" varchar(64) NOT NULL UNIQUE,
  "office_id" uuid NOT NULL REFERENCES "portal_offices"("id") ON DELETE CASCADE,
  "visible_statuses" jsonb DEFAULT '[]' NOT NULL,
  "eta" timestamp,
  "custom_notes" text,
  "expires_at" timestamp,
  "revoked_at" timestamp,
  "view_count" integer DEFAULT 0 NOT NULL,
  "last_viewed_at" timestamp,
  "created_by_host_id" uuid REFERENCES "portal_hosts"("id") ON DELETE SET NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "tracking_links_office_idx" ON "tracking_links" ("office_id");

CREATE TABLE IF NOT EXISTS "tracking_link_jobs" (
  "tracking_link_id" uuid NOT NULL REFERENCES "tracking_links"("id") ON DELETE CASCADE,
  "job_id" uuid NOT NULL REFERENCES "jobs"("id") ON DELETE CASCADE,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "tracking_link_jobs_pk" ON "tracking_link_jobs" ("tracking_link_id", "job_id");
CREATE INDEX IF NOT EXISTS "tracking_link_jobs_job_idx" ON "tracking_link_jobs" ("job_id");

CREATE TABLE IF NOT EXISTS "tracking_link_views" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tracking_link_id" uuid NOT NULL REFERENCES "tracking_links"("id") ON DELETE CASCADE,
  "viewed_at" timestamp DEFAULT now() NOT NULL,
  "ip_hash" varchar(64),
  "user_agent" varchar(255)
);

CREATE INDEX IF NOT EXISTS "tracking_link_views_link_idx" ON "tracking_link_views" ("tracking_link_id", "viewed_at");
