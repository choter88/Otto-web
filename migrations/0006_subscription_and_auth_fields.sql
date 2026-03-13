-- Stripe subscription fields on portal_offices
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "stripe_customer_id" text;
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "stripe_subscription_id" text;
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "subscription_status" text DEFAULT 'trialing';
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "trial_ends_at" timestamp;
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "current_period_end" timestamp;
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "plan_tier" text DEFAULT 'standard';

-- Password reset fields on portal_users
ALTER TABLE "portal_users" ADD COLUMN IF NOT EXISTS "password_reset_token_hash" text;
ALTER TABLE "portal_users" ADD COLUMN IF NOT EXISTS "password_reset_expires_at" timestamp;
