BEGIN;

ALTER TABLE portal_offices
  ADD COLUMN IF NOT EXISTS host_replacement_pending boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS host_replacement_started_at timestamp;

DO $$
BEGIN
  CREATE TYPE portal_claim_status AS ENUM ('issued', 'consumed', 'expired', 'revoked');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE portal_claim_purpose AS ENUM ('host_setup', 'host_replace');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE portal_audit_event_type AS ENUM (
    'claim_code_created',
    'claim_code_verified',
    'claim_code_consumed',
    'claim_code_expired',
    'host_replaced_started',
    'host_replaced_completed'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS portal_desktop_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  office_id uuid NOT NULL REFERENCES portal_offices(id) ON DELETE CASCADE,
  token_hash varchar(128) NOT NULL UNIQUE,
  token_last4 varchar(4) NOT NULL,
  status portal_claim_status NOT NULL DEFAULT 'issued',
  purpose portal_claim_purpose NOT NULL DEFAULT 'host_setup',
  expires_at timestamp NOT NULL,
  consumed_at timestamp,
  consumed_by_host_fingerprint varchar(255),
  created_by_user_id uuid REFERENCES portal_users(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS portal_desktop_claims_office_status_idx
  ON portal_desktop_claims (office_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS portal_desktop_claims_expires_at_idx
  ON portal_desktop_claims (expires_at);

CREATE TABLE IF NOT EXISTS portal_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  office_id uuid NOT NULL REFERENCES portal_offices(id) ON DELETE CASCADE,
  event_type portal_audit_event_type NOT NULL,
  actor_user_id uuid REFERENCES portal_users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS portal_audit_events_office_created_idx
  ON portal_audit_events (office_id, created_at DESC);

COMMIT;
