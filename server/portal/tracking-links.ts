import { Router } from "express";
import { randomBytes, createHash, timingSafeEqual } from "crypto";
import { z } from "zod";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { checkRateLimit, hashIpForRateLimit } from "../rate-limit";
import {
  trackingLinks,
  trackingLinkEvents,
  trackingLinkJobs,
  portalHosts,
  portalOffices,
} from "@shared/schema";
import {
  PATIENT_STATUS_VALUES,
  PATIENT_STATUS_SYNONYMS,
  isPatientStatus,
  labelFor,
  legacyStatusToEnum,
  normalizeLabelChoices,
  type PatientStatus,
} from "./tracking-status-map";

// Minimized model. The portal stores ONLY:
//   - opaque token (128-bit base64url)
//   - office_id (internal — used for rate-limit scoping + lifecycle auth,
//     never returned by the public endpoint)
//   - lifecycle timestamps (created/updated/expires/revoked)
//   - an append-only (status enum, occurred_at) event log
//   - opaque desktop job UUIDs for coverage filtering
//
// The public endpoint returns only labeled (status, at) events. No
// patient identity, no office identity, no order details, no notes,
// no ETA, no jobType, no labels other than the portal-owned vocabulary.
//
// Legacy desktop payload compatibility: older desktops send `jobs[]`
// with jobType/currentStatus/history, plus `visibleStatuses`,
// `statusCatalog`, `eta`, `customNotes`, `notes`. The create/update
// schemas use `.passthrough()` and we extract only what we store. The
// `/notes` and `/refresh-catalog` endpoints exist as 204 no-ops so
// older clients don't error out during rollout.

const TOKEN_BYTES = 16;
const DEFAULT_EXPIRY_DAYS = 30;
const MAX_JOBS_PER_LINK = 10;

function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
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

function buildPublicUrl(req: any, token: string): string {
  const proto = (req.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0]?.trim()
    || req.protocol
    || "https";
  const host = req.get("host");
  return `${proto}://${host}/track/${token}`;
}

// Resolve a coverage row set to an array of job IDs.
async function jobIdsForLink(linkId: string): Promise<string[]> {
  const rows = await db.select({ jobId: trackingLinkJobs.jobId })
    .from(trackingLinkJobs)
    .where(eq(trackingLinkJobs.trackingLinkId, linkId));
  return rows.map((r) => r.jobId);
}

// Backward-compat serializer for the desktop's existing TrackingLinkRecord
// parser. New desktops can ignore most fields; old desktops parse them as
// empty arrays / nulls thanks to defensive parsing on that side. Nothing
// here exposes PHI: jobIds are opaque desktop UUIDs, and the rest is
// either lifecycle or empty.
async function serializeLink(link: typeof trackingLinks.$inferSelect, req: any) {
  const jobIds = await jobIdsForLink(link.id);
  return {
    id: link.id,
    token: link.token,
    url: buildPublicUrl(req, link.token),
    jobIds,
    // Empty arrays/nulls for legacy fields. Older desktops tolerate them.
    jobs: [],
    visibleStatuses: [],
    statusCatalog: [],
    eta: null,
    customNotes: null,
    notes: [],
    expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
    revokedAt: link.revokedAt ? link.revokedAt.toISOString() : null,
    viewCount: 0,
    lastViewedAt: null,
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt.toISOString(),
  };
}

// Extract the canonical event payload from a legacy desktop sync-job
// payload (`currentStatus` + optional `appendHistory`) or a new-style
// event payload (`status` + `occurredAt`). Returns null when the status
// can't be mapped onto the enum (out-of-vocabulary office-custom IDs).
interface EventEmission {
  status: PatientStatus;
  occurredAt: Date;
}

function emissionFromLegacyStatus(rawStatus: unknown, rawAt: unknown): EventEmission | null {
  const mapped = legacyStatusToEnum(rawStatus);
  if (!mapped) return null;
  if (typeof rawAt !== "string") return null;
  const at = new Date(rawAt);
  if (Number.isNaN(at.getTime())) return null;
  return { status: mapped, occurredAt: at };
}

async function appendEvent(linkId: string, emission: EventEmission) {
  await db.insert(trackingLinkEvents).values({
    trackingLinkId: linkId,
    status: emission.status,
    occurredAt: emission.occurredAt,
  }).onConflictDoNothing();
  await db.update(trackingLinks)
    .set({ updatedAt: new Date() })
    .where(eq(trackingLinks.id, linkId));
}

// ── request schemas ────────────────────────────────────────────────

// Legacy/new union: accept old desktop's `jobs[]` shape AND new
// desktop's `jobIds[]`. Either yields the same coverage set; we ignore
// jobType/currentStatus/history and everything else from the legacy
// shape.
const legacyJobSchema = z.object({
  id: z.string().min(1).max(64),
}).passthrough();

// Use .passthrough() so unknown legacy fields don't fail validation.
// We persist only what we extract explicitly.
const createSchema = z.object({
  hostToken: z.string().min(1),
  // New shape: opaque job UUIDs only.
  jobIds: z.array(z.string().min(1).max(64)).min(1).max(MAX_JOBS_PER_LINK).optional(),
  // Legacy shape: full job objects. We pull `id` and drop the rest.
  jobs: z.array(legacyJobSchema).min(1).max(MAX_JOBS_PER_LINK).optional(),
  expiresAt: z.string().datetime().optional().nullable(),
  // New-shape: optional initial status event the desktop wants on the
  // timeline right away (so the very first patient page render shows
  // "Order received · now" rather than an empty timeline).
  initialStatus: z.string().min(1).max(32).optional(),
  initialStatusAt: z.string().datetime().optional(),
}).passthrough();

const updateSchema = z.object({
  hostToken: z.string().min(1),
  jobIds: z.array(z.string().min(1).max(64)).min(1).max(MAX_JOBS_PER_LINK).optional(),
  jobs: z.array(legacyJobSchema).min(1).max(MAX_JOBS_PER_LINK).optional(),
  expiresAt: z.string().datetime().optional().nullable(),
}).passthrough();

const revokeSchema = z.object({ hostToken: z.string().min(1) }).strict();

const listSchema = z.object({
  hostToken: z.string().min(1),
  jobIds: z.array(z.string().min(1).max(64)).min(1).max(20),
}).strict();

const eventSchema = z.object({
  hostToken: z.string().min(1),
  // New-style: enum value + ISO timestamp. The desktop maps office-custom
  // statuses to the enum locally before posting; anything out-of-vocab
  // is dropped on that side rather than smuggled through as free text.
  status: z.string().min(1).max(32),
  occurredAt: z.string().datetime(),
  // Target a specific link. The desktop owns per-link visibility config
  // and fans out across covering links itself, calling once per link
  // so per-link gating works.
  linkId: z.string().uuid().optional(),
  // Legacy fallback for older desktops that send jobId instead.
  // When linkId is absent and jobId is present, the portal fans out to
  // every active office link covering jobId.
  jobId: z.string().min(1).max(64).optional(),
}).strict();

// Legacy /sync-job payload — kept verbatim so older desktops still
// resolve their fire-and-forget calls. Translated into an event append.
const syncJobSchema = z.object({
  hostToken: z.string().min(1),
  jobId: z.string().min(1).max(64),
  currentStatus: z.string().min(1).max(50),
  statusChangedAt: z.string().datetime(),
  appendHistory: z.object({
    status: z.string().min(1).max(50),
    at: z.string().datetime(),
  }).strict().optional(),
}).passthrough();

// ── coverage helpers ───────────────────────────────────────────────

function coverageFromBody(data: { jobIds?: string[]; jobs?: Array<{ id: string }> }): string[] {
  if (Array.isArray(data.jobIds) && data.jobIds.length > 0) return Array.from(new Set(data.jobIds));
  if (Array.isArray(data.jobs) && data.jobs.length > 0) {
    return Array.from(new Set(data.jobs.map((j) => j.id).filter((s): s is string => typeof s === "string" && s.length > 0)));
  }
  return [];
}

async function replaceCoverage(linkId: string, jobIds: string[]) {
  await db.delete(trackingLinkJobs).where(eq(trackingLinkJobs.trackingLinkId, linkId));
  if (jobIds.length === 0) return;
  await db.insert(trackingLinkJobs).values(
    jobIds.map((jobId) => ({ trackingLinkId: linkId, jobId })),
  ).onConflictDoNothing();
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

      const rateLimitKey = `tracking-create:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
      if (await checkRateLimit(rateLimitKey, "tracking-create", 60, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const jobIds = coverageFromBody(data);
      if (jobIds.length === 0) {
        return res.status(400).json({ error: "jobIds (or legacy jobs[]) is required", code: "VALIDATION_ERROR" });
      }

      const expiresAt = data.expiresAt
        ? new Date(data.expiresAt)
        : new Date(Date.now() + DEFAULT_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

      const token = generateToken();

      const [link] = await db.insert(trackingLinks).values({
        token,
        officeId: verified.office.id,
        expiresAt,
        createdByHostId: verified.host.id,
      }).returning();

      await replaceCoverage(link.id, jobIds);

      // Optional initial event (new desktops); silently ignored if the
      // status isn't in the canonical enum (the desktop is supposed to
      // map first, but be permissive on the wire).
      if (data.initialStatus) {
        const mapped = legacyStatusToEnum(data.initialStatus) ?? (isPatientStatus(data.initialStatus) ? (data.initialStatus as PatientStatus) : null);
        if (mapped) {
          const at = data.initialStatusAt ? new Date(data.initialStatusAt) : new Date();
          if (!Number.isNaN(at.getTime())) {
            await appendEvent(link.id, { status: mapped, occurredAt: at });
          }
        }
      }

      res.status(201).json(await serializeLink(link, req));
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] create failed");
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/list — list links covering given jobIds
  router.post("/list", async (req, res) => {
    try {
      const data = listSchema.parse(req.body);

      const rateLimitKey = `tracking-list:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
      if (await checkRateLimit(rateLimitKey, "tracking-list", 120, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      // Find link IDs whose coverage intersects the requested jobIds,
      // scoped to this office.
      const coverageRows = await db.select({
        linkId: trackingLinkJobs.trackingLinkId,
      })
        .from(trackingLinkJobs)
        .innerJoin(trackingLinks, eq(trackingLinks.id, trackingLinkJobs.trackingLinkId))
        .where(
          and(
            inArray(trackingLinkJobs.jobId, data.jobIds),
            eq(trackingLinks.officeId, verified.office.id),
          ),
        );

      const linkIds = Array.from(new Set(coverageRows.map((r) => r.linkId)));
      if (linkIds.length === 0) {
        return res.json({ links: [] });
      }

      const links = await db.select()
        .from(trackingLinks)
        .where(inArray(trackingLinks.id, linkIds))
        .orderBy(desc(trackingLinks.createdAt));

      const out = await Promise.all(links.map((l) => serializeLink(l, req)));
      res.json({ links: out });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] list failed");
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // PATCH /license/v1/tracking-links/:id — update
  // Only `jobIds` coverage and `expiresAt` are mutable now. Legacy
  // payload fields are accepted-and-ignored.
  router.patch("/:id", async (req, res) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      const data = updateSchema.parse(req.body);

      const rateLimitKey = `tracking-update:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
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
      if (typeof data.expiresAt !== "undefined") {
        updateValues.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
      }
      await db.update(trackingLinks).set(updateValues).where(eq(trackingLinks.id, id));

      const newCoverage = coverageFromBody(data);
      if (newCoverage.length > 0) {
        await replaceCoverage(id, newCoverage);
      }

      const [updated] = await db.select().from(trackingLinks).where(eq(trackingLinks.id, id));
      res.json(await serializeLink(updated, req));
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] update failed");
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/:id/notes
  // LEGACY no-op. Old desktops still call this; we acknowledge but never
  // persist or forward note content. Notes live exclusively on the
  // desktop now.
  router.post("/:id/notes", async (req, res) => {
    try {
      const data = z.object({ hostToken: z.string().min(1) }).passthrough().parse(req.body);
      const rateLimitKey = `tracking-notes:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
      if (await checkRateLimit(rateLimitKey, "tracking-notes", 120, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }
      // Don't even verify the host token — that requires a DB hit on
      // every legacy ping. 204 is the right shape for old clients
      // regardless. The note content is discarded silently.
      res.status(204).end();
    } catch {
      res.status(204).end();
    }
  });

  // POST /license/v1/tracking-links/:id/revoke
  router.post("/:id/revoke", async (req, res) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      const data = revokeSchema.parse(req.body);

      const rateLimitKey = `tracking-revoke:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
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
      console.error("[tracking-links] revoke failed");
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/refresh-catalog
  // LEGACY no-op. Labels are now portal-owned and immutable per the
  // canonical enum — there's no per-office catalog to refresh.
  router.post("/refresh-catalog", async (_req, res) => {
    res.status(204).end();
  });

  // GET /license/v1/tracking-links/label-options
  // Returns the canonical synonym lists. The desktop renders these as
  // the office-settings picker UI. No host-token required — the list
  // is identical for every office and contains no PHI.
  router.get("/label-options", (_req, res) => {
    res.set("Cache-Control", "public, max-age=3600");
    res.json({
      statuses: PATIENT_STATUS_VALUES.map((id) => ({
        id,
        synonyms: PATIENT_STATUS_SYNONYMS[id],
      })),
    });
  });

  // GET /license/v1/tracking-links/label-choices
  // Read the office's current per-status synonym selection. Host-token-
  // authed. Returns { choices: { received: 0, in_progress: 2, ... } }.
  router.post("/label-choices", async (req, res) => {
    try {
      const data = z.object({ hostToken: z.string().min(1) }).strict().parse(req.body);
      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }
      const [office] = await db.select({ choices: portalOffices.trackingLabelChoices })
        .from(portalOffices)
        .where(eq(portalOffices.id, verified.office.id));
      res.json({ choices: (office?.choices ?? {}) as Record<string, number> });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] label-choices read failed");
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // PATCH /license/v1/tracking-links/label-choices
  // Write the office's per-status synonym selection. Body is a
  // { status: index } map; indices outside the synonym range are
  // dropped server-side (defensive — desktop UI should never send them).
  router.patch("/label-choices", async (req, res) => {
    try {
      const data = z.object({
        hostToken: z.string().min(1),
        choices: z.record(z.string(), z.number().int()),
      }).strict().parse(req.body);

      const rateLimitKey = `tracking-labels:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
      if (await checkRateLimit(rateLimitKey, "tracking-labels", 30, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const normalized = normalizeLabelChoices(data.choices);
      await db.update(portalOffices)
        .set({ trackingLabelChoices: normalized })
        .where(eq(portalOffices.id, verified.office.id));

      res.json({ choices: normalized });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] label-choices write failed");
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/events — new-style event append.
  // The desktop maps its internal status to the canonical enum locally,
  // then posts (status, occurredAt) here. Idempotent on the unique
  // (link, status, occurred_at) index.
  router.post("/events", async (req, res) => {
    try {
      const data = eventSchema.parse(req.body);

      const rateLimitKey = `tracking-events:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
      if (await checkRateLimit(rateLimitKey, "tracking-events", 600, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      if (!isPatientStatus(data.status)) {
        return res.status(400).json({ error: "status must be a known enum value", code: "VALIDATION_ERROR" });
      }
      if (!data.linkId && !data.jobId) {
        return res.status(400).json({ error: "linkId or jobId is required", code: "VALIDATION_ERROR" });
      }

      const candidates = await db.select()
        .from(trackingLinks)
        .where(and(
          eq(trackingLinks.officeId, verified.office.id),
          isNull(trackingLinks.revokedAt),
        ));

      let updated = 0;
      for (const link of candidates) {
        if (data.linkId && link.id !== data.linkId) continue;
        if (data.jobId) {
          const coverage = await jobIdsForLink(link.id);
          if (!coverage.includes(data.jobId)) continue;
        }
        await appendEvent(link.id, { status: data.status as PatientStatus, occurredAt: new Date(data.occurredAt) });
        updated++;
      }

      res.json({ ok: true, updatedLinks: updated });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] events failed");
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/sync-job — legacy fire-and-forget
  // path. Translates the legacy currentStatus into an enum event for
  // every active office link covering jobId. Out-of-vocab statuses are
  // dropped silently (old desktops never knew about the enum).
  router.post("/sync-job", async (req, res) => {
    try {
      const data = syncJobSchema.parse(req.body);

      const rateLimitKey = `tracking-sync:${data.hostToken.slice(0, 8)}:${hashIpForRateLimit(req.ip)}`;
      if (await checkRateLimit(rateLimitKey, "tracking-sync", 600, 60)) {
        return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
      }

      const verified = await verifyHostToken(data.hostToken);
      if (!verified) {
        return res.status(401).json({ error: "Invalid or deactivated host token", code: "INVALID_HOST_TOKEN" });
      }

      const emission = emissionFromLegacyStatus(data.currentStatus, data.statusChangedAt);
      if (!emission) {
        // Unmappable status — nothing to do. Don't surface as an error;
        // older desktops fire-and-forget these.
        return res.json({ ok: true, updatedLinks: 0 });
      }

      // Find active office links that cover this jobId.
      const coverageRows = await db.select({
        linkId: trackingLinkJobs.trackingLinkId,
      })
        .from(trackingLinkJobs)
        .innerJoin(trackingLinks, eq(trackingLinks.id, trackingLinkJobs.trackingLinkId))
        .where(
          and(
            eq(trackingLinkJobs.jobId, data.jobId),
            eq(trackingLinks.officeId, verified.office.id),
            isNull(trackingLinks.revokedAt),
          ),
        );

      let updatedCount = 0;
      for (const row of coverageRows) {
        await appendEvent(row.linkId, emission);
        updatedCount++;
      }

      // appendHistory: also translate that if present (older clients
      // sometimes batch two-state transitions in one call).
      if (data.appendHistory) {
        const more = emissionFromLegacyStatus(data.appendHistory.status, data.appendHistory.at);
        if (more && (more.status !== emission.status || more.occurredAt.getTime() !== emission.occurredAt.getTime())) {
          for (const row of coverageRows) {
            await appendEvent(row.linkId, more);
          }
        }
      }

      res.json({ ok: true, updatedLinks: updatedCount });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] sync-job failed");
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  return router;
}

/**
 * Shapes the public track-link response. Pure function: takes
 * already-safe primitives and returns EXACTLY the minimal object the
 * public endpoint is allowed to emit — no office id, no job id, no
 * jobType, no order copy, no notes, no ETA, no patient identity. Any
 * future field must be added here deliberately (and mirrored in
 * server/track-payload.test.ts) rather than leaking in via a spread.
 */
export function buildTrackResponse(
  events: Array<{ status: PatientStatus; label: string; at: string }>,
  updatedAt: string,
): { events: { status: PatientStatus; label: string; at: string }[]; updatedAt: string } {
  return {
    events: events.map((e) => ({ status: e.status, label: e.label, at: e.at })),
    updatedAt,
  };
}

/**
 * Public, unauthenticated lookup. Returns ONLY:
 *   - events: [{ status, label, at }]
 *   - updatedAt: ISO timestamp
 *
 * No office id, no job id, no jobType, no order copy, no notes, no
 * ETA. Cache-Control no-store. No view-count, no UA capture, no IP
 * persistence (rate-limit uses a hashed bucket only — see rate-limit.ts).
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

      // Rate-limit on a hashed IP bucket and a short token prefix.
      const ipBucket = hashIpForRateLimit(req.ip);
      if (await checkRateLimit(`track-ip:${ipBucket}`, "track-public-ip", 120, 3600)) {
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

      // Look up the office's per-status synonym choice (single small
      // integer per status, stored on the office record). Used only to
      // pick from a fixed synonym list — no free-text leakage.
      const [office] = await db.select({ choices: portalOffices.trackingLabelChoices })
        .from(portalOffices)
        .where(eq(portalOffices.id, link.officeId));
      const choices = (office?.choices ?? {}) as Record<string, unknown>;

      const events = await db.select({
        status: trackingLinkEvents.status,
        occurredAt: trackingLinkEvents.occurredAt,
      })
        .from(trackingLinkEvents)
        .where(eq(trackingLinkEvents.trackingLinkId, link.id))
        .orderBy(asc(trackingLinkEvents.occurredAt));

      // Filter out any rows whose status drifted out of the enum (should
      // be impossible — we validate on write — but defense in depth).
      const filtered = events
        .filter((e) => isPatientStatus(e.status))
        .map((e) => ({
          status: e.status as PatientStatus,
          label: labelFor(e.status as PatientStatus, choices),
          at: e.occurredAt.toISOString(),
        }));

      res.json(buildTrackResponse(filtered, link.updatedAt.toISOString()));
    } catch (error: any) {
      // Bare error — never log request body or token. The middleware
      // exclusion in server/index.ts skips body capture for this path,
      // but be conservative here too.
      console.error("[track] public lookup failed");
      res.status(404).json({ error: "Link not found" });
    }
  });

  return router;
}

// Convenience export — keeps the existing import surface stable in
// `server/portal/index.ts`.
export { PATIENT_STATUS_VALUES };
