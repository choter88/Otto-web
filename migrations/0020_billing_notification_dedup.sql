-- Add dedup columns for proactive billing notifications.
-- cardExpiryNotifiedAt — timestamp of last expiring-card email (item 10)
-- lastPastDueNotifiedStage — tracks which dunning email stages fired (item 11)

ALTER TABLE portal_offices ADD COLUMN card_expiry_notified_at TIMESTAMP;
ALTER TABLE portal_offices ADD COLUMN last_past_due_notified_stage TEXT;
