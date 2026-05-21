-- Client recovery tokens allow a Client workstation to re-authenticate
-- after losing its session (e.g. reinstall, crash recovery) without
-- requiring the office admin to manually pair it again. The Host issues
-- a short-lived signed token; the portal stores only a SHA-256 hash.
-- Tokens are single-use and expire on first use or on revocation.

CREATE TABLE IF NOT EXISTS "portal_client_recoveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "office_id" uuid NOT NULL REFERENCES "portal_offices"("id") ON DELETE CASCADE,
  "token_hash" varchar(64) NOT NULL UNIQUE,
  "label" varchar(120),
  "created_at" timestamp NOT NULL DEFAULT now(),
  "last_used_at" timestamp,
  "revoked_at" timestamp
);

CREATE INDEX IF NOT EXISTS "portal_client_recoveries_office_idx"
  ON "portal_client_recoveries" ("office_id");
