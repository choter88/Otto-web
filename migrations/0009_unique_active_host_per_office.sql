-- Ensure only one active (non-deactivated) host per office.
-- This prevents race conditions where concurrent activation requests
-- could both insert a portal_hosts row for the same office.
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS
  portal_hosts_office_active_unique
  ON portal_hosts (office_id)
  WHERE deactivated_at IS NULL;
