-- Pricing tier columns for portal_offices
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "pricing_tier" text NOT NULL DEFAULT 'core';
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "tablet_addon_enabled" boolean NOT NULL DEFAULT false;
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "pricing_phase" text NOT NULL DEFAULT 'standard';
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "monthly_price_cents" integer NOT NULL DEFAULT 5900;
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "pricing_locked_at" timestamp;
