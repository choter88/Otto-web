CREATE TABLE IF NOT EXISTS "rate_limit_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ip" text NOT NULL,
  "endpoint" text NOT NULL,
  "window_start" timestamp NOT NULL,
  "request_count" integer DEFAULT 1 NOT NULL
);

CREATE INDEX IF NOT EXISTS "rate_limit_log_ip_endpoint_idx" ON "rate_limit_log" ("ip", "endpoint", "window_start");
