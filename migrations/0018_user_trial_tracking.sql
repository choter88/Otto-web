-- Add per-user trial tracking to prevent trial reset exploit.
-- firstTrialAt is set once when a user's first office trial is initialized.
-- Subsequent office activations check this field to deny new trials.

ALTER TABLE portal_users ADD COLUMN first_trial_at TIMESTAMP;

-- Backfill: for existing owners whose offices have had a trial,
-- set firstTrialAt to when the trial was started (trialEndsAt - 7 days).
UPDATE portal_users
SET first_trial_at = o.trial_ends_at - INTERVAL '7 days'
FROM portal_office_admins a
JOIN portal_offices o ON o.id = a.office_id
WHERE a.user_id = portal_users.id
  AND a.role = 'owner'
  AND o.trial_ends_at IS NOT NULL
  AND portal_users.first_trial_at IS NULL;
