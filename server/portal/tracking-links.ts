import { Router } from "express";
import { randomBytes, createHash, timingSafeEqual } from "crypto";
import { z } from "zod";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../db";
import { checkRateLimit } from "../rate-limit";
import {
  trackingLinks,
  trackingLinkJobs,
  trackingLinkViews,
  jobs,
  jobStatusHistory,
  portalHosts,
  portalOffices,
} from "@shared/schema";
import { DEFAULT_VISIBLE_STATUSES, SIDE_STATE_STATUSES, patientLabelFor } from "./tracking-status-map";
import { scanNotesForPhi } from "./phi-scan";

const DELAYED_STATUS_ID = "delayed";

const TOKEN_BYTES = 32; // 256-bit
const DEFAULT_EXPIRY_DAYS_AFTER_COMPLETED = 30;

function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

function hashIp(ip: string): string {
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

function tokenHash(token: string): Buffer {
  return createHash("sha256").update(token).digest();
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

const createSchema = z.object({
  hostToken: z.string().min(1),
  jobIds: z.array(z.string().uuid()).min(1).max(10),
  visibleStatuses: visibleStatusesSchema.optional(),
  eta: z.string().datetime().optional().nullable(),
  customNotes: z.string().max(500).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
});

const updateSchema = z.object({
  hostToken: z.string().min(1),
  visibleStatuses: visibleStatusesSchema.optional(),
  eta: z.string().datetime().optional().nullable(),
  customNotes: z.string().max(500).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
  // Allow the desktop to mutate the linked job set in case the user adds/
  // removes a job from the group that the link tracks.
  jobIds: z.array(z.string().uuid()).min(1).max(10).optional(),
});

const revokeSchema = z.object({
  hostToken: z.string().min(1),
});

const listSchema = z.object({
  hostToken: z.string().min(1),
  jobIds: z.array(z.string().uuid()).min(1).max(20),
});

function buildPublicUrl(req: any, token: string): string {
  const proto = (req.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0]?.trim()
    || req.protocol
    || "https";
  const host = req.get("host");
  return `${proto}://${host}/track/${token}`;
}

async function jobsForOffice(jobIds: string[], officeId: string) {
  if (jobIds.length === 0) return [];
  return db.select()
    .from(jobs)
    .where(and(inArray(jobs.id, jobIds), eq(jobs.officeId, officeId)));
}

function serializeLink(link: typeof trackingLinks.$inferSelect, jobIds: string[], req: any) {
  return {
    id: link.id,
    token: link.token,
    url: buildPublicUrl(req, link.token),
    jobIds,
    visibleStatuses: link.visibleStatuses,
    eta: link.eta ? link.eta.toISOString() : null,
    customNotes: link.customNotes,
    expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
    revokedAt: link.revokedAt ? link.revokedAt.toISOString() : null,
    viewCount: link.viewCount,
    lastViewedAt: link.lastViewedAt ? link.lastViewedAt.toISOString() : null,
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt.toISOString(),
  };
}

/**
 * Creates the host-token-authenticated router for tracking link CRUD. Mounted
 * by mountPortalRoutes() under `/license/v1/tracking-links/*` so it sits next
 * to the other host-token-authed endpoints (checkin, invite-code, feedback).
 */
export function createTrackingLinksRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  // POST /license/v1/tracking-links — create a new tracking link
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

      // All target jobs must belong to the host's office.
      const officeJobs = await jobsForOffice(data.jobIds, verified.office.id);
      if (officeJobs.length !== data.jobIds.length) {
        return res.status(404).json({ error: "One or more jobs not found for this office", code: "JOBS_NOT_FOUND" });
      }

      // Server-side PHI scan on notes before persisting.
      const phi = scanNotesForPhi({
        notes: data.customNotes ?? null,
        jobs: officeJobs.map((j) => ({
          patientFirstInitial: j.patientFirstInitial,
          patientLastName: j.patientLastName,
          phone: j.phone,
        })),
      });
      if (!phi.ok) {
        return res.status(400).json({ error: phi.reason, code: "PHI_DETECTED" });
      }

      const visible = (data.visibleStatuses && data.visibleStatuses.length > 0)
        ? data.visibleStatuses
        : DEFAULT_VISIBLE_STATUSES;

      // Default expiry: 30 days from now, recomputed if the job hits "completed".
      const expiresAt = data.expiresAt
        ? new Date(data.expiresAt)
        : new Date(Date.now() + DEFAULT_EXPIRY_DAYS_AFTER_COMPLETED * 24 * 60 * 60 * 1000);

      const token = generateToken();

      const result = await db.transaction(async (tx) => {
        const [link] = await tx.insert(trackingLinks).values({
          token,
          officeId: verified.office.id,
          visibleStatuses: visible,
          eta: data.eta ? new Date(data.eta) : null,
          customNotes: data.customNotes ?? null,
          expiresAt,
          createdByHostId: verified.host.id,
        }).returning();

        await tx.insert(trackingLinkJobs).values(
          officeJobs.map((j) => ({ trackingLinkId: link.id, jobId: j.id })),
        );

        return link;
      });

      res.status(201).json(serializeLink(result, officeJobs.map((j) => j.id), req));
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] create failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/list — list tracking links for given jobs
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

      // Scope to the office to avoid cross-office leakage.
      const linkJobRows = await db.select({
        trackingLinkId: trackingLinkJobs.trackingLinkId,
        jobId: trackingLinkJobs.jobId,
      })
        .from(trackingLinkJobs)
        .innerJoin(trackingLinks, eq(trackingLinks.id, trackingLinkJobs.trackingLinkId))
        .where(and(
          inArray(trackingLinkJobs.jobId, data.jobIds),
          eq(trackingLinks.officeId, verified.office.id),
        ));

      const linkIds = Array.from(new Set(linkJobRows.map((r) => r.trackingLinkId)));
      if (linkIds.length === 0) {
        return res.json({ links: [] });
      }

      const links = await db.select()
        .from(trackingLinks)
        .where(inArray(trackingLinks.id, linkIds))
        .orderBy(desc(trackingLinks.createdAt));

      const jobIdsByLink = new Map<string, string[]>();
      for (const row of linkJobRows) {
        const arr = jobIdsByLink.get(row.trackingLinkId) ?? [];
        arr.push(row.jobId);
        jobIdsByLink.set(row.trackingLinkId, arr);
      }

      res.json({
        links: links.map((l) => serializeLink(l, jobIdsByLink.get(l.id) ?? [], req)),
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] list failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // PATCH /license/v1/tracking-links/:id — update config of an existing link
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

      // If jobIds is being changed, validate first.
      let nextJobs: { id: string }[] | null = null;
      if (data.jobIds) {
        const officeJobs = await jobsForOffice(data.jobIds, verified.office.id);
        if (officeJobs.length !== data.jobIds.length) {
          return res.status(404).json({ error: "One or more jobs not found", code: "JOBS_NOT_FOUND" });
        }
        nextJobs = officeJobs.map((j) => ({ id: j.id }));
      }

      // PHI scan if notes were touched. Use the new job set if provided,
      // otherwise resolve the link's existing jobs to scan against.
      if (typeof data.customNotes !== "undefined") {
        const targetIds = nextJobs
          ? nextJobs.map((j) => j.id)
          : (await db.select({ jobId: trackingLinkJobs.jobId })
              .from(trackingLinkJobs)
              .where(eq(trackingLinkJobs.trackingLinkId, id))
            ).map((r) => r.jobId);

        const targetJobs = targetIds.length > 0
          ? await db.select().from(jobs).where(inArray(jobs.id, targetIds))
          : [];

        const phi = scanNotesForPhi({
          notes: data.customNotes,
          jobs: targetJobs.map((j) => ({
            patientFirstInitial: j.patientFirstInitial,
            patientLastName: j.patientLastName,
            phone: j.phone,
          })),
        });
        if (!phi.ok) {
          return res.status(400).json({ error: phi.reason, code: "PHI_DETECTED" });
        }
      }

      const updateValues: Partial<typeof trackingLinks.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (typeof data.visibleStatuses !== "undefined") updateValues.visibleStatuses = data.visibleStatuses;
      if (typeof data.eta !== "undefined") updateValues.eta = data.eta ? new Date(data.eta) : null;
      if (typeof data.customNotes !== "undefined") updateValues.customNotes = data.customNotes;
      if (typeof data.expiresAt !== "undefined") updateValues.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;

      await db.transaction(async (tx) => {
        await tx.update(trackingLinks).set(updateValues).where(eq(trackingLinks.id, id));
        if (nextJobs) {
          await tx.delete(trackingLinkJobs).where(eq(trackingLinkJobs.trackingLinkId, id));
          await tx.insert(trackingLinkJobs).values(
            nextJobs.map((j) => ({ trackingLinkId: id, jobId: j.id })),
          );
        }
      });

      const [updated] = await db.select().from(trackingLinks).where(eq(trackingLinks.id, id));
      const updatedJobs = await db.select({ jobId: trackingLinkJobs.jobId })
        .from(trackingLinkJobs)
        .where(eq(trackingLinkJobs.trackingLinkId, id));

      res.json(serializeLink(updated, updatedJobs.map((r) => r.jobId), req));
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message, code: "VALIDATION_ERROR" });
      }
      console.error("[tracking-links] update failed:", error);
      res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    }
  });

  // POST /license/v1/tracking-links/:id/revoke — revoke an existing link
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

  return router;
}

/**
 * Public, unauthenticated lookup. Mounted at /api/track/:token by the app.
 * Returns ONLY non-PHI fields — no patient name, no office identity, no
 * tray number, no order ID. Identical 404s for invalid/revoked/expired so
 * the endpoint isn't an enumeration oracle.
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

      // Per-IP and per-token rate limits. Per-IP: 120/h. Per-token: 60/h.
      // Using ip-only first lets us reject scrapers before we touch the DB.
      const ipKey = `track-ip:${req.ip}`;
      if (await checkRateLimit(ipKey, "track-public-ip", 120, 3600)) {
        return res.status(429).json({ error: "Too many requests" });
      }
      const tokenKey = `track-token:${token.slice(0, 16)}`;
      if (await checkRateLimit(tokenKey, "track-public-token", 60, 3600)) {
        return res.status(429).json({ error: "Too many requests" });
      }

      const [link] = await db.select().from(trackingLinks).where(eq(trackingLinks.token, token));
      if (!link) {
        return res.status(404).json({ error: "Link not found" });
      }

      const now = new Date();
      const expired = link.expiresAt && link.expiresAt.getTime() < now.getTime();
      if (link.revokedAt || expired) {
        return res.status(404).json({ error: "Link not found" });
      }

      // Fetch linked jobs.
      const linkJobIdRows = await db.select({ jobId: trackingLinkJobs.jobId })
        .from(trackingLinkJobs)
        .where(eq(trackingLinkJobs.trackingLinkId, link.id));
      const jobIds = linkJobIdRows.map((r) => r.jobId);

      if (jobIds.length === 0) {
        return res.status(404).json({ error: "Link not found" });
      }

      const jobRows = await db.select().from(jobs).where(inArray(jobs.id, jobIds));

      // Visible-status whitelist for timeline rendering. We strip side-state
      // statuses (currently just `delayed`) — they're rendered as a banner
      // above the timeline rather than as a sequential step.
      const rawVisible = Array.isArray(link.visibleStatuses) && link.visibleStatuses.length > 0
        ? (link.visibleStatuses as string[])
        : DEFAULT_VISIBLE_STATUSES;
      const timelineStatuses = rawVisible.filter((s) => !SIDE_STATE_STATUSES.has(s));

      // Pull all status history for these jobs so we can compute, per job,
      // the most recent non-delayed status (the "where are we" anchor).
      const histRows = jobIds.length > 0
        ? await db.select({
            jobId: jobStatusHistory.jobId,
            newStatus: jobStatusHistory.newStatus,
            changedAt: jobStatusHistory.changedAt,
          })
          .from(jobStatusHistory)
          .where(inArray(jobStatusHistory.jobId, jobIds))
          .orderBy(jobStatusHistory.changedAt)
        : [];

      const trackedJobs = jobRows.map((j) => {
        const isDelayed = j.status === DELAYED_STATUS_ID;
        // Compute effectiveStatus: when a job's current status is `delayed`,
        // walk history backwards to find the most recent non-delayed status,
        // so the timeline still anchors to a real workflow step ("In
        // production") rather than disappearing.
        let effectiveStatus = j.status;
        if (isDelayed) {
          const reversed = histRows.filter((h) => h.jobId === j.id).slice().reverse();
          const lastNormal = reversed.find((h) => h.newStatus !== DELAYED_STATUS_ID);
          effectiveStatus = lastNormal?.newStatus ?? "in_progress";
        }

        const isVisibleStatus = timelineStatuses.includes(effectiveStatus);

        // Visible history excludes side states — the patient timeline is the
        // sequential workflow journey, not delay events.
        const history = histRows
          .filter((h) => h.jobId === j.id && timelineStatuses.includes(h.newStatus))
          .map((h) => ({
            status: h.newStatus,
            label: patientLabelFor(h.newStatus),
            at: h.changedAt.toISOString(),
          }));

        return {
          jobType: j.jobType,
          effectiveStatus,
          effectiveLabel: patientLabelFor(effectiveStatus),
          isVisibleStatus,
          isDelayed,
          delayedSince: isDelayed ? j.statusChangedAt.toISOString() : null,
          statusChangedAt: j.statusChangedAt.toISOString(),
          history,
        };
      });

      // Fire-and-forget audit + view counter.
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

      // Brief "your glasses" / "your glasses and contacts" phrase used in the
      // page subhead. Uses jobType counts only — no patient identity.
      const typeCounts = new Map<string, number>();
      for (const j of jobRows) {
        typeCounts.set(j.jobType, (typeCounts.get(j.jobType) ?? 0) + 1);
      }
      const orderSummary = summarizeOrder(typeCounts);

      // Shared timeline if all jobs report the same effectiveStatus, otherwise
      // the client falls back to per-job timelines.
      const distinctEffective = new Set(trackedJobs.map((j) => j.effectiveStatus));
      const sharedStatus = distinctEffective.size === 1
        ? {
            id: trackedJobs[0].effectiveStatus,
            label: trackedJobs[0].effectiveLabel,
            isVisible: trackedJobs[0].isVisibleStatus,
          }
        : null;

      const anyDelayed = trackedJobs.some((j) => j.isDelayed);
      const earliestDelayedSince = trackedJobs
        .map((j) => j.delayedSince)
        .filter((d): d is string => Boolean(d))
        .sort()[0] ?? null;

      res.json({
        orderSummary,
        jobCount: jobRows.length,
        sharedStatus,
        anyDelayed,
        delayedSince: earliestDelayedSince,
        visibleStatuses: timelineStatuses.map((id) => ({ id, label: patientLabelFor(id) })),
        eta: link.eta ? link.eta.toISOString() : null,
        notes: link.customNotes ?? null,
        jobs: trackedJobs,
        lastUpdated: now.toISOString(),
      });
    } catch (error: any) {
      console.error("[tracking-links] public lookup failed:", error);
      // Generic response — no detail leak.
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
