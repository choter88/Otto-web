#!/usr/bin/env tsx
/**
 * One-time cleanup: rewrite every existing tracking_links row into the
 * minimized model.
 *
 * For each link:
 *   1. Derive a (status enum, occurred_at) event sequence from the
 *      legacy `jobs_snapshot[].history[]` + `currentStatus`,
 *      mapping each old status id through `legacyStatusToEnum` and
 *      dropping unmappable values.
 *   2. INSERT those events into `tracking_link_events`
 *      (ON CONFLICT DO NOTHING — safe to re-run).
 *   3. INSERT each `jobs_snapshot[].id` into `tracking_link_jobs`
 *      so the desktop's `/list` lookup still resolves.
 *
 * Run with `--dry-run` first. Prints counts of links touched, events
 * created, jobs covered, and statuses dropped. Run without the flag
 * to write. Idempotent — re-running is a no-op once events exist.
 *
 * DOES NOT drop the legacy columns. After this script reports clean,
 * apply `migrations/0027_minimize_tracking_links.sql` via `db:push`
 * (or psql) to remove `jobs_snapshot`, `visible_statuses`,
 * `status_catalog`, `notes`, `custom_notes`, `eta`, `view_count`,
 * `last_viewed_at` and the `tracking_link_views` table.
 *
 * Usage:
 *   DATABASE_URL=... npx tsx scripts/cleanup-tracking-pii.ts --dry-run
 *   DATABASE_URL=... npx tsx scripts/cleanup-tracking-pii.ts
 */

import { sql } from "drizzle-orm";
import { db } from "../server/db";
import { legacyStatusToEnum, type PatientStatus } from "../server/portal/tracking-status-map";

interface LegacyLinkRow {
  id: string;
  jobs_snapshot: unknown;
  updated_at: Date;
  created_at: Date;
}

interface LegacyHistoryEntry {
  status: string;
  at: string;
}

interface LegacySnapshot {
  id: string;
  jobType?: string;
  currentStatus?: string;
  statusChangedAt?: string;
  history?: LegacyHistoryEntry[];
}

const DRY_RUN = process.argv.includes("--dry-run");

async function main() {
  console.log(`[cleanup-tracking-pii] mode=${DRY_RUN ? "DRY-RUN" : "WRITE"}`);
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required");
    process.exit(2);
  }

  // Read raw — the new schema in shared/schema.ts no longer exposes the
  // legacy JSONB columns, so we go straight to SQL.
  const rows = (await db.execute(sql`
    SELECT id, jobs_snapshot, updated_at, created_at
    FROM tracking_links
  `)) as unknown as { rows: LegacyLinkRow[] };

  const linkRows: LegacyLinkRow[] = Array.isArray((rows as any).rows)
    ? (rows as any).rows
    : (rows as unknown as LegacyLinkRow[]);

  let linksTouched = 0;
  let eventsInserted = 0;
  let jobsCovered = 0;
  let unmappableStatuses = 0;
  const droppedStatusIds = new Map<string, number>();

  for (const link of linkRows) {
    const snapshots = parseSnapshots(link.jobs_snapshot);
    if (snapshots.length === 0) continue;

    const events = deriveEvents(snapshots, link.updated_at, droppedStatusIds);
    const jobIds = snapshots.map((s) => s.id).filter((s) => typeof s === "string" && s.length > 0);

    if (events.length === 0 && jobIds.length === 0) continue;
    linksTouched++;

    if (!DRY_RUN) {
      for (const ev of events) {
        await db.execute(sql`
          INSERT INTO tracking_link_events (tracking_link_id, status, occurred_at)
          VALUES (${link.id}, ${ev.status}, ${ev.occurredAt.toISOString()})
          ON CONFLICT (tracking_link_id, status, occurred_at) DO NOTHING
        `);
      }
      for (const jobId of jobIds) {
        await db.execute(sql`
          INSERT INTO tracking_link_jobs (tracking_link_id, job_id)
          VALUES (${link.id}, ${jobId})
          ON CONFLICT (tracking_link_id, job_id) DO NOTHING
        `);
      }
    }

    eventsInserted += events.length;
    jobsCovered += jobIds.length;
  }

  for (const [, count] of droppedStatusIds) unmappableStatuses += count;

  console.log("");
  console.log(`Links scanned:        ${linkRows.length}`);
  console.log(`Links touched:        ${linksTouched}`);
  console.log(`Events ${DRY_RUN ? "would insert" : "inserted"}: ${eventsInserted}`);
  console.log(`Job coverage rows ${DRY_RUN ? "would insert" : "inserted"}: ${jobsCovered}`);
  console.log(`Unmappable status occurrences dropped: ${unmappableStatuses}`);

  if (droppedStatusIds.size > 0) {
    console.log("\nDropped status ids (count):");
    const entries = Array.from(droppedStatusIds.entries()).sort((a, b) => b[1] - a[1]);
    for (const [id, count] of entries) {
      console.log(`  ${id.padEnd(30)} ${count}`);
    }
  }

  if (DRY_RUN) {
    console.log("\nDry-run only. Re-run without --dry-run to write.");
  } else {
    console.log("\nWrite complete. Next: apply 0027_minimize_tracking_links.sql via drizzle-kit push.");
  }
}

function parseSnapshots(raw: unknown): LegacySnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: LegacySnapshot[] = [];
  for (const s of raw) {
    if (!s || typeof s !== "object") continue;
    const obj = s as Record<string, unknown>;
    if (typeof obj.id !== "string") continue;
    out.push({
      id: obj.id,
      jobType: typeof obj.jobType === "string" ? obj.jobType : undefined,
      currentStatus: typeof obj.currentStatus === "string" ? obj.currentStatus : undefined,
      statusChangedAt: typeof obj.statusChangedAt === "string" ? obj.statusChangedAt : undefined,
      history: Array.isArray(obj.history)
        ? obj.history
            .filter((h: unknown): h is Record<string, unknown> =>
              !!h && typeof h === "object" && typeof (h as any).status === "string" && typeof (h as any).at === "string")
            .map((h: any) => ({ status: String(h.status), at: String(h.at) }))
        : undefined,
    });
  }
  return out;
}

interface DerivedEvent {
  status: PatientStatus;
  occurredAt: Date;
}

function deriveEvents(
  snapshots: LegacySnapshot[],
  linkUpdatedAt: Date,
  droppedStatusIds: Map<string, number>,
): DerivedEvent[] {
  // Merge history across snapshots into a single canonical timeline.
  // The portal-side privacy model treats the link as one "order" — we
  // don't preserve per-job event streams. Take the earliest occurrence
  // of each (status enum) across all snapshots so the patient sees the
  // first time the order reached each stage.
  const earliestByEnum = new Map<PatientStatus, Date>();
  const seenRawIds = new Set<string>();

  const consider = (rawStatus: string, atIso: string) => {
    seenRawIds.add(rawStatus);
    const at = new Date(atIso);
    if (Number.isNaN(at.getTime())) return;
    const mapped = legacyStatusToEnum(rawStatus);
    if (!mapped) {
      droppedStatusIds.set(rawStatus, (droppedStatusIds.get(rawStatus) ?? 0) + 1);
      return;
    }
    const existing = earliestByEnum.get(mapped);
    if (!existing || at.getTime() < existing.getTime()) {
      earliestByEnum.set(mapped, at);
    }
  };

  for (const s of snapshots) {
    for (const h of s.history ?? []) consider(h.status, h.at);
    // Trailing state — only record if it isn't already in history.
    if (s.currentStatus && s.statusChangedAt) {
      consider(s.currentStatus, s.statusChangedAt);
    }
  }

  return Array.from(earliestByEnum.entries())
    .map(([status, occurredAt]) => ({ status, occurredAt }))
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
