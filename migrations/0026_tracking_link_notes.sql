-- Timestamped patient-notes log on tracking_links.
--
-- Replaces the previous single-string `custom_notes` field with an
-- append-only array so the patient sees a chronological timeline of
-- updates instead of just the most recent one. Each entry shape:
--   { id: uuid, content: string, createdAt: ISO-string }
--
-- `custom_notes` stays around for backward compatibility — the public
-- lookup falls back to it (rendered as a single virtual entry) when
-- `notes` is empty so existing tracking links don't lose their note
-- mid-flight after this ships. Newly-added notes always go to the
-- `notes` array; once a link has anything in `notes`, custom_notes is
-- ignored for rendering.
ALTER TABLE "tracking_links"
  ADD COLUMN IF NOT EXISTS "notes" jsonb DEFAULT '[]'::jsonb NOT NULL;
