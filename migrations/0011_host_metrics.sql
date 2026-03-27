-- Add metrics column to portal_hosts for anonymous usage stats from desktop check-ins
ALTER TABLE portal_hosts ADD COLUMN IF NOT EXISTS metrics jsonb;

COMMENT ON COLUMN portal_hosts.metrics IS 'Anonymous usage metrics from desktop check-in: { activeJobs, archivedJobs, totalUsers, clientCount, platform }';
