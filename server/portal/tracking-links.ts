import { Router } from "express";
import { randomBytes, createHash, timingSafeEqual } from "crypto";
import { z } from "zod";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { checkRateLimit } from "../rate-limit";
import {
  trackingLinks,
  trackingLinkViews,
  portalHosts,
  portalOffices,
} from "@shared/schema";
import { DEFAULT_VISIBLE_STATUSES, SIDE_STATE_STATUSES, patientLabelFor, type StatusCatalogEntry } from "./tracking-status-map";

// Snapshot model: otto-web does NOT join to the legacy `jobs` table. The
// desktop is the source of truth for job state and pushes snapshots /
// updates to us. PHI scanning happens on the desktop (it has the patient
// data); the `customNotes` field arriving here is already-vetted text.
//
// PHI guarantee — what this endpoint accepts (and rejects):
//   ACCEPTED:  hostToken, jobs[{id,jobType,currentStatus,statusChangedAt,
//              history[]}], visibleStatuses[], statusCatalog[{id,label}],
//              eta, customNotes (PHI-scanned upstream), expiresAt.
//   REJECTED:  Any other field is ignored by zod's strict parse — there
//              is no `req.body` passthrough. The only free-text field
//              is `customNotes`, which the desktop scans before sending.
//   STORED:    Identical to accepted. No PHI is persisted.

// 128-bit opaque token = 22 base64url chars. Same security category as
// UUID v4 (122 bits is the standard for unguessable identifiers); rate-
// limited public lookup leaves no realistic attack surface. Kept short
// so the URL fits comfortably in an SMS / Weave message:
//   https://ottojobtracker.com/track/<22 chars>  ≈ 55 chars total.
const TOKEN_BYTES = 16;
const DEFAULT_EXPIRY_DAYS = 30;
const DELAYED_STATUS_ID = "delayed";

interface TrackingJobSnapshot {
  id: string;
  jobType: string;
  currentStatus: string;
  statusChangedAt: string;
  history?: Array<{ status: string; at: string }>;
}

function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

function hashIp(ip: string): string {
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

async function verifyHostToken(hostToken: string) {
  const incomingHash = createHash("sha256").update(hostToken).digest("hex");
  const activeHosts = await db.select()
    .from(portalHosts)
    .where(isNull(portalHosts.deactivatedAt));

  let matchedHost = null;
  for (const host of activeHosts) {
    if (host.hostTokenHash.length !== incomingHash.length) continue;
    const a = Buffer.from(host.hostTokenHash, "hex");
    const b = Buffer.from(incomingHash, "hex");
    if (a.length === b.length && timingSafeEqual(a, b)) {
      matchedHost = host;
      break;
    }
  }
  if (!matchedHost) return null;

  const [office] = await db.select()
    .from(portalOffices)
    .where(eq(portalOffices.id, matchedHost.officeId));

  if (!office) return null;
  return { host: matchedHost, office };
}

const visibleStatusesSchema = z.array(z.string().min(1).max(50)).max(20);

// Timestamped notes log. Each entry is created on the desktop (so the
// id is desktop-assigned for idempotency on retries) and append-only
// from the portal's perspective. Length caps mirror customNotes (the
// legacy single-string field) so the wire-shape constraints don't
// regress with the new model.
const noteEntrySchema = z.object({
  id: z.string().min(1).max(64),
  content: z.string().min(1).max(500),
  createdAt: z.string().datetime(),
}).strict();

interface TrackingNoteEntry {
  id: string;
  content: string;
  createdAt: string;
}

function notesFromLink(link: typeof trackingLinks.$inferSelect): TrackingNoteEntry[] {
  const raw = link.notes;
  if (!Array.isArray(raw)) return [];
  return raw as TrackingNoteEntry[];
}

const jobSnapshotSchema = z.object({
  id: z.string().min(1).max(64),
  jobType: z.string().min(1).max(50),
  currentStatus: z.string().min(1).max(50),
  statusChangedAt: z.string().datetime(),
  history: z.array(z.object({
    status: z.string().min(1).max(50),
    at: z.string().datetime(),
  })).max(50).optional(),
}).strict();

// Catalog labels are length-capped so an office can't smuggle long free-
// text (or PHI by accident) into a status name. Standard IDs are always
// rendered with our static map regardless of catalog content.
const statusCatalogSchema = z.array(
  z.object({
    id: z.string().min(1).max(50),
    label: z.string().min(1).max(60),
  }).strict(),
).max(30);

const createSchema = z.object({
  hostToken: z.string().min(1),
  jobs: z.array(jobSnapshotSchema).min(1).max(10),
  visibleStatuses: visibleStatusesSchema.optional(),
  statusCatalog: statusCatalogSchema.optional(),
  eta: z.string().datetime().optional().nullable(),
  customNotes: z.string().max(500).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
}).strict();

const updateSchema = z.object({
  hostToken: z.string().min(1),
  visibleStatuses: visibleStatusesSchema.optional(),
  statusCatalog: statusCatalogSchema.optional(),
  eta: z.string().datetime().optional().nullable(),
  customNotes: z.string().max(500).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
  jobs: z.array(jobSnapshotSchema).min(1).max(10).optional(),
}).strict();

const revokeSchema = z.object({ hostToken: z.string().min(1) }).strict();

const listSchema = z.object({
  hostToken: z.string().min(1),
  jobIds: z.array(z.string().min(1).max(64)).min(1).max(20),
}).strict();

const syncJobSchema = z.object({
  hostToken: z.string().min(1),
  jobId: z.string().min(1).max(64),
  jobType: z.string().min(1).max(50).optional(),
  currentStatus: z.string().min(1).max(50),
  statusChangedAt: z.string().datetime(),
  appendHistory: z.object({
    status: z.string().min(1).max(50),
    at: z.string().datetime(),
  }).strict().optional(),
  // Latest office status catalog. Optional — when present, replaces the
  // link's stored catalog so label changes propagate as jobs progress.
  statusCatalog: statusCatalogSchema.optional(),
}).strict();

function buildPublicUrl(req: any, token: string): string {
  const proto = (req.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0]?.trim()
    || req.protocol
    || "https";
  const host = req.get("host");
  return `${proto}://${host}/track/${token}`;
}

function snapshotsFromLink(link: typeof trackingLinks.$inferSelect): TrackingJobSnapshot[] {
  const raw = link.jobsSnapshot;
  if (!Array.isArray(raw)) return [];
  return raw as TrackingJobSnapshot[];
}

function catalogFromLink(link: typeof trackingLinks.$inferSelect): StatusCatalogEntry[] {
  const raw = link.statusCatalog;
  if (!Array.isArray(raw)) return [];
  return raw as StatusCatalogEntry[];
}

function serializeLink(link: typeof trackingLinks.$inferSelect, req: any) {
  const snapshots = snapshotsFromLink(link);
  return {
    id: link.id,
    token: link.token,
    url: buildPublicUrl(req, link.token),
    jobIds: snapshots.map((s) => s.id),
    jobs: snapshots,
    visibleStatuses: link.visibleStatuses,
    statusCatalog: link.statusCatalog,
    eta: link.eta ? link.eta.toISOString() : null,
    customNotes: link.customNotes,
    notes: notesFromLink(link),
    expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
    revokedAt: link.revokedAt ? link.revokedAt.toISOString() : null,
    viewCount: link.viewCount,
    lastViewedAt: link.lastViewedAt ? link.lastViewedAt.toISOString() : null,
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt.toISOString(),
  };
}

/**
 * Host-token-authed CRUD. Mounted at /license/v1/tracking-links/* by
 * mountPortalRoutes.
 */
export function createTrackingLinksRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  // POST /license/v1/tracking-links — create
  router.post("/", async (req, res) => {
    try {
      const data = createSchema.parse(req.body);

      const rateLimitKey = `tracking-create:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "tracking-create", 60, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const visible = (data.visibleStatuses && data.visibleStatuses.length > 0)
        ? data.visibleStatuses
        : DEFAULT_VISIBLE_STATUSES;

      const expiresAt = data.expiresAt
        ? new Date(data.expiresAt)
        : new Date(Date.now() + DEFAULT_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

      const token = generateToken();

      const [link] = await db.insert(trackingLinks).values({
        token,
        officeId: verified.office.id,
        visibleStatuses: visible,
        jobsSnapshot: data.jobs,
        statusCatalog: data.statusCatalog ?? [],
        eta: data.eta ? new Date(data.eta) : null,
        customNotes: data.customNotes ?? null,
        expiresAt,
        createdByHostId: verified.host.id,
      }).returning();

      res.status(201).json(serializeLink(link, req));
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] create failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/list — list links covering given jobIds
  router.post("/list", async (req, res) => {
    try {
      const data = listSchema.parse(req.body);

      const rateLimitKey = `tracking-list:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "tracking-list", 120, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      // Pull the office's links and filter in JS by jobId membership in the
      // JSONB array. For typical office sizes this is well below DB pressure;
      // we can promote to a GIN index + @> query if it ever matters.
      const allLinks = await db.select()
        .from(trackingLinks)
        .where(eq(trackingLinks.officeId, verified.office.id))
        .orderBy(desc(trackingLinks.createdAt));

      const jobIdSet = new Set(data.jobIds);
      const matching = allLinks.filter((link) => {
        const snapshots = snapshotsFromLink(link);
        return snapshots.some((s) => jobIdSet.has(s.id));
      });

      res.json({ links: matching.map((l) => serializeLink(l, req)) });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] list failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // PATCH /license/v1/tracking-links/:id — update
  router.patch("/:id", async (req, res) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      const data = updateSchema.parse(req.body);

      const rateLimitKey = `tracking-update:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "tracking-update", 60, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const [existing] = await db.select()
        .from(trackingLinks)
        .where(and(eq(trackingLinks.id, id), eq(trackingLinks.officeId, verified.office.id)));
      if (!existing) {
        return res.status(404).json({ error: "Tracking link not found", code: "NOT_FOUND" });
      }

      const updateValues: Partial<typeof trackingLinks.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (typeof data.visibleStatuses !== "undefined") updateValues.visibleStatuses = data.visibleStatuses;
      if (typeof data.statusCatalog !== "undefined") updateValues.statusCatalog = data.statusCatalog;
      if (typeof data.eta !== "undefined") updateValues.eta = data.eta ? new Date(data.eta) : null;
      if (typeof data.customNotes !== "undefined") updateValues.customNotes = data.customNotes;
      if (typeof data.expiresAt !== "undefined") updateValues.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
      if (typeof data.jobs !== "undefined") updateValues.jobsSnapshot = data.jobs;

      await db.update(trackingLinks).set(updateValues).where(eq(trackingLinks.id, id));
      const [updated] = await db.select().from(trackingLinks).where(eq(trackingLinks.id, id));
      res.json(serializeLink(updated, req));
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] update failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/:id/notes — append a timestamped
  // note. Desktop assigns the id (so a retried request doesn't double-
  // post) and the createdAt timestamp; we just append after validating
  // the entry shape and capping the total log length so a hostile or
  // buggy desktop can't flood the JSONB column.
  router.post("/:id/notes", async (req, res) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      const data = z.object({
        hostToken: z.string().min(1),
        note: noteEntrySchema,
      }).strict().parse(req.body);

      const rateLimitKey = `tracking-notes:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "tracking-notes", 120, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const [existing] = await db.select()
        .from(trackingLinks)
        .where(and(eq(trackingLinks.id, id), eq(trackingLinks.officeId, verified.office.id)));
      if (!existing) {
        return res.status(404).json({ error: "Tracking link not found", code: "NOT_FOUND" });
      }
      if (existing.revokedAt) {
        return res.status(409).json({ error: "Link is revoked", code: "LINK_REVOKED" });
      }

      const current = notesFromLink(existing);
      // Idempotent: a retry that re-submits an existing id is a no-op.
      if (current.some((n) => n.id === data.note.id)) {
        const [refreshed] = await db.select().from(trackingLinks).where(eq(trackingLinks.id, id));
        return res.json(serializeLink(refreshed, req));
      }
      // Cap total notes per link. 50 covers any realistic patient
      // workflow (typical link lives 30 days); past that we drop the
      // oldest rather than rejecting writes, so the most recent
      // updates are always visible.
      const MAX_NOTES = 50;
      const next = [...current, data.note];
      const trimmed = next.length > MAX_NOTES ? next.slice(next.length - MAX_NOTES) : next;

      await db.update(trackingLinks)
        .set({ notes: trimmed, updatedAt: new Date() })
        .where(eq(trackingLinks.id, id));
      const [updated] = await db.select().from(trackingLinks).where(eq(trackingLinks.id, id));
      res.status(201).json(serializeLink(updated, req));
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] add-note failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/:id/revoke
  router.post("/:id/revoke", async (req, res) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      const data = revokeSchema.parse(req.body);

      const rateLimitKey = `tracking-revoke:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "tracking-revoke", 30, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const [existing] = await db.select()
        .from(trackingLinks)
        .where(and(eq(trackingLinks.id, id), eq(trackingLinks.officeId, verified.office.id)));
      if (!existing) {
        return res.status(404).json({ error: "Tracking link not found", code: "NOT_FOUND" });
      }

      if (!existing.revokedAt) {
        await db.update(trackingLinks)
          .set({ revokedAt: new Date(), updatedAt: new Date() })
          .where(eq(trackingLinks.id, id));
      }

      res.json({ ok: true });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] revoke failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/refresh-catalog — bulk catalog update.
  // Called by the desktop when office.settings.customStatuses changes so
  // existing links pick up label edits immediately. Single-query update
  // to every active link in this office.
  router.post("/refresh-catalog", async (req, res) => {
    try {
      const data = z.object({
        hostToken: z.string().min(1),
        statusCatalog: statusCatalogSchema,
      }).strict().parse(req.body);

      const rateLimitKey = `tracking-catalog:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "tracking-catalog", 30, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const result = await db.update(trackingLinks)
        .set({ statusCatalog: data.statusCatalog, updatedAt: new Date() })
        .where(and(
          eq(trackingLinks.officeId, verified.office.id),
          isNull(trackingLinks.revokedAt),
        ));

      res.json({ ok: true });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] refresh-catalog failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/sync-job — desktop pushes a status change
  // for a single job. We update every active tracking link in this office
  // whose snapshot includes that jobId. Idempotent: passing the same status
  // twice is a no-op.
  router.post("/sync-job", async (req, res) => {
    try {
      const data = syncJobSchema.parse(req.body);

      const rateLimitKey = `tracking-sync:${data.hostToken.slice(0, 8)}:${req.ip}`;
      if (await checkRateLimit(rateLimitKey, "tracking-sync", 600, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      // Find every (un-revoked) link in this office whose snapshot includes
      // the jobId. We pull and filter in JS — same reasoning as `list`.
      const candidates = await db.select()
        .from(trackingLinks)
        .where(and(
          eq(trackingLinks.officeId, verified.office.id),
          isNull(trackingLinks.revokedAt),
        ));

      let updatedCount = 0;
      for (const link of candidates) {
        const snapshots = snapshotsFromLink(link);
        const idx = snapshots.findIndex((s) => s.id === data.jobId);
        if (idx === -1) continue;

        const next = [...snapshots];
        const existing = next[idx];
        const history = (existing.history ?? []).slice();
        if (data.appendHistory) {
          history.push(data.appendHistory);
        }
        next[idx] = {
          id: existing.id,
          jobType: data.jobType ?? existing.jobType,
          currentStatus: data.currentStatus,
          statusChangedAt: data.statusChangedAt,
          history,
        };

        const linkUpdate: Partial<typeof trackingLinks.$inferInsert> = {
          jobsSnapshot: next,
          updatedAt: new Date(),
        };
        if (typeof data.statusCatalog !== "undefined") {
          linkUpdate.statusCatalog = data.statusCatalog;
        }
        await db.update(trackingLinks)
          .set(linkUpdate)
          .where(eq(trackingLinks.id, link.id));
        updatedCount++;
      }

      res.json({ ok: true, updatedLinks: updatedCount });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] sync-job failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  return router;
}

/**
 * Public, unauthenticated lookup. Reads strictly from the snapshot — no
 * cross-table joins, no PHI fields.
 */
export function createPublicTrackRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });

  router.get("/:token", async (req, res) => {
    try {
      const token = String(req.params.token || "");
      if (token.length < 16 || token.length > 64 || !/^[A-Za-z0-9_-]+$/.test(token)) {
        return res.status(404).json({ error: "Link not found" });
      }

      const ipKey = `track-ip:${req.ip}`;
      if (await checkRateLimit(ipKey, "track-public-ip", 120, 3600)) {
        return res.status(429).json({ error: "Too many requests" });
      }
      const tokenKey = `track-token:${token.slice(0, 16)}`;
      if (await checkRateLimit(tokenKey, "track-public-token", 60, 3600)) {
        return res.status(429).json({ error: "Too many requests" });
      }

      const [link] = await db.select().from(trackingLinks).where(eq(trackingLinks.token, token));
      if (!link) return res.status(404).json({ error: "Link not found" });

      const now = new Date();
      const expired = link.expiresAt && link.expiresAt.getTime() < now.getTime();
      if (link.revokedAt || expired) return res.status(404).json({ error: "Link not found" });

      const snapshots = snapshotsFromLink(link);
      if (snapshots.length === 0) return res.status(404).json({ error: "Link not found" });

      const catalog = catalogFromLink(link);
      const rawVisible = Array.isArray(link.visibleStatuses) && link.visibleStatuses.length > 0
        ? (link.visibleStatuses as string[])
        : DEFAULT_VISIBLE_STATUSES;
      const timelineStatuses = rawVisible.filter((s) => !SIDE_STATE_STATUSES.has(s));

      const trackedJobs = snapshots.map((j) => {
        const isDelayed = j.currentStatus === DELAYED_STATUS_ID;

        let effectiveStatus = j.currentStatus;
        if (isDelayed) {
          const reversed = (j.history ?? []).slice().reverse();
          const lastNormal = reversed.find((h) => h.status !== DELAYED_STATUS_ID);
          effectiveStatus = lastNormal?.status ?? "in_progress";
        }

        const isVisibleStatus = timelineStatuses.includes(effectiveStatus);

        // Visible-only history (timestamps for the patient page timeline).
        const history = (j.history ?? [])
          .filter((h) => timelineStatuses.includes(h.status))
          .map((h) => ({ status: h.status, label: patientLabelFor(h.status, catalog), at: h.at }));

        // The status the patient should see as their current position on
        // the timeline. If the job's actual current status is hidden from
        // them (e.g. office hides "Quality Check" but the job is there),
        // fall back to the most recent VISIBLE status reached. Without
        // this, every step renders as pending and the patient sees an
        // empty timeline.
        let latestVisibleStatus: string | null = null;
        if (isVisibleStatus) {
          latestVisibleStatus = effectiveStatus;
        } else if (history.length > 0) {
          latestVisibleStatus = history[history.length - 1].status;
        }
        const latestVisibleLabel = latestVisibleStatus
          ? patientLabelFor(latestVisibleStatus, catalog)
          : null;

        return {
          jobType: j.jobType,
          effectiveStatus,
          effectiveLabel: patientLabelFor(effectiveStatus, catalog),
          isVisibleStatus,
          latestVisibleStatus,
          latestVisibleLabel,
          isDelayed,
          delayedSince: isDelayed ? j.statusChangedAt : null,
          statusChangedAt: j.statusChangedAt,
          history,
        };
      });

      // Audit + view counter (fire-and-forget).
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      const ua = (req.headers["user-agent"] || "").toString().slice(0, 255);
      setImmediate(async () => {
        try {
          await db.insert(trackingLinkViews).values({
            trackingLinkId: link.id,
            ipHash: hashIp(ip),
            userAgent: ua || null,
          });
          await db.update(trackingLinks)
            .set({ viewCount: link.viewCount + 1, lastViewedAt: now })
            .where(eq(trackingLinks.id, link.id));
        } catch (e) {
          console.error("[tracking-links] view audit failed:", e);
        }
      });

      const typeCounts = new Map<string, number>();
      for (const j of snapshots) {
        typeCounts.set(j.jobType, (typeCounts.get(j.jobType) ?? 0) + 1);
      }
      const orderSummary = summarizeOrder(typeCounts);

      // Shared timeline only when every job is at the same effectiveStatus.
      // Pick the conservative position for the visible timeline: the
      // EARLIEST latestVisibleStatus across the jobs (lowest index in
      // visibleStatuses) so we never overstate a job's progress.
      const distinctEffective = new Set(trackedJobs.map((j) => j.effectiveStatus));
      let sharedStatus: {
        id: string;
        label: string;
        isVisible: boolean;
        latestVisibleStatus: string | null;
        latestVisibleLabel: string | null;
      } | null = null;
      if (distinctEffective.size === 1) {
        let chosen = trackedJobs[0];
        let chosenIdx = chosen.latestVisibleStatus
          ? timelineStatuses.indexOf(chosen.latestVisibleStatus)
          : -1;
        for (const j of trackedJobs.slice(1)) {
          const idx = j.latestVisibleStatus
            ? timelineStatuses.indexOf(j.latestVisibleStatus)
            : -1;
          if (idx < chosenIdx || (chosenIdx === -1 && idx >= 0)) {
            chosen = j;
            chosenIdx = idx;
          }
        }
        sharedStatus = {
          id: chosen.effectiveStatus,
          label: chosen.effectiveLabel,
          isVisible: chosen.isVisibleStatus,
          latestVisibleStatus: chosen.latestVisibleStatus,
          latestVisibleLabel: chosen.latestVisibleLabel,
        };
      }

      const anyDelayed = trackedJobs.some((j) => j.isDelayed);
      const earliestDelayedSince = trackedJobs
        .map((j) => j.delayedSince)
        .filter((d): d is string => Boolean(d))
        .sort()[0] ?? null;

      // Notes timeline. The append-only `notes` array supersedes the
      // legacy single-string `customNotes` field. If the link pre-dates
      // the migration (notes empty, customNotes set), surface
      // customNotes as a single virtual entry timestamped to the
      // link's last update so existing links don't lose their note on
      // deploy.
      const storedNotes = notesFromLink(link);
      const noteEntries =
        storedNotes.length > 0
          ? storedNotes.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          : link.customNotes && link.customNotes.trim().length > 0
            ? [{ id: "legacy", content: link.customNotes, createdAt: link.updatedAt.toISOString() }]
            : [];

      res.json({
        orderSummary,
        jobCount: snapshots.length,
        sharedStatus,
        anyDelayed,
        delayedSince: earliestDelayedSince,
        visibleStatuses: timelineStatuses.map((id) => ({ id, label: patientLabelFor(id, catalog) })),
        eta: link.eta ? link.eta.toISOString() : null,
        // Kept for back-compat with any existing client reading
        // `notes` as a string; null when we have structured entries
        // (the new field below takes precedence).
        notes: storedNotes.length > 0 ? null : link.customNotes ?? null,
        noteEntries,
        jobs: trackedJobs,
        lastUpdated: now.toISOString(),
      });
    } catch (error: any) {
      console.error("[tracking-links] public lookup failed:", error);
      res.status(404).json({ error: "Link not found" });
    }
  });

  return router;
}

function summarizeOrder(typeCounts: Map<string, number>): {
  copy: string;
  parts: { jobType: string; count: number }[];
} {
  const parts = Array.from(typeCounts.entries()).map(([jobType, count]) => ({ jobType, count }));
  if (parts.length === 0) return { copy: "your order", parts };

  const friendly = (id: string) => {
    switch (id) {
      case "glasses": return "glasses";
      case "sunglasses": return "sunglasses";
      case "contacts": return "contacts";
      case "prescription": return "prescription";
      default: return id.replace(/_/g, " ");
    }
  };

  const totalQty = parts.reduce((acc, p) => acc + p.count, 0);
  const labels = parts.map((p) => `${p.count > 1 ? `${p.count} ` : ""}${friendly(p.jobType)}`);
  const list = labels.length === 1
    ? labels[0]
    : labels.length === 2
      ? `${labels[0]} and ${labels[1]}`
      : `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;

  return {
    copy: totalQty === 1 ? `your ${list} order` : `your ${list}`,
    parts,
  };
}
