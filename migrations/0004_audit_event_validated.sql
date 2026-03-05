BEGIN;
ALTER TYPE portal_audit_event_type ADD VALUE IF NOT EXISTS 'claim_code_validated' AFTER 'claim_code_verified';
COMMIT;
