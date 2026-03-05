BEGIN;

ALTER TABLE portal_hosts
  ADD COLUMN IF NOT EXISTS local_addresses jsonb,
  ADD COLUMN IF NOT EXISTS pairing_code varchar(32),
  ADD COLUMN IF NOT EXISTS tls_fingerprint256 varchar(255),
  ADD COLUMN IF NOT EXISTS connection_info_updated_at timestamp;

COMMIT;
