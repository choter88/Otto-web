CREATE TABLE IF NOT EXISTS "portal_invite_codes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "office_id" uuid NOT NULL REFERENCES "portal_offices"("id") ON DELETE CASCADE,
  "code_hash" text NOT NULL,
  "code_last4" text NOT NULL,
  "created_by" uuid REFERENCES "portal_users"("id") ON DELETE SET NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "expires_at" timestamp NOT NULL,
  "used_count" integer DEFAULT 0 NOT NULL,
  "max_uses" integer DEFAULT 999 NOT NULL,
  "revoked_at" timestamp,
  "status" text DEFAULT 'active' NOT NULL
);

CREATE INDEX IF NOT EXISTS "portal_invite_codes_office_status_idx" ON "portal_invite_codes" ("office_id", "status");
