-- Seat-based pricing columns for portal_offices
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "client_slots" integer NOT NULL DEFAULT 1;
ALTER TABLE "portal_offices" ADD COLUMN IF NOT EXISTS "tablet_slots" integer NOT NULL DEFAULT 0;
