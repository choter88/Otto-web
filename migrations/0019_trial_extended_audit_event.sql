-- Add 'trial_extended' to the portal audit event enum.
-- Powers the super-admin Extend Trial action.

ALTER TYPE portal_audit_event_type ADD VALUE IF NOT EXISTS 'trial_extended';
