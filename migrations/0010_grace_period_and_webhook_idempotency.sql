-- Grace period tracking: records when an office first entered past_due
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "past_due_at" timestamp;

-- Backfill: any office currently past_due gets pastDueAt = now
UPDATE "portal_offices"
SET "past_due_at" = NOW()
WHERE "subscription_status" = 'past_due' AND "past_due_at" IS NULL;

-- Webhook idempotency: track processed Stripe event IDs
CREATE TABLE IF NOT EXISTS "stripe_webhook_events" (
  "event_id" varchar(255) PRIMARY KEY,
  "event_type" varchar(100) NOT NULL,
  "processed_at" timestamp DEFAULT NOW() NOT NULL
);
