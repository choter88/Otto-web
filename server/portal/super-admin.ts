import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import {
  portalOffices,
  portalHosts,
  portalOfficeAdmins,
  portalUsers,
  portalAuditEvents,
  portalFeedback,
  portalOfficeDailyActivity,
  portalOfficeRawEvents,
} from "@shared/schema";
import { and, count, desc, asc, eq, gte, lte, like, isNull, isNotNull, sql } from "drizzle-orm";
import { requireSuperAdmin } from "./auth";
import { buildSuperAdminAuditEvent } from "./super-admin-audit";

// Analytics dashboard is keyed off Pacific Time so that "today" in the UI
// matches the operator's wall clock (Otto HQ + most customers are PST/PDT)
// rather than UTC, which is otherwise 7–8 hours ahead.
const ANALYTICS_TZ = "America/Los_Angeles";

const pacificDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: ANALYTICS_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function pacificDateString(date: Date): string {
  // en-CA gives YYYY-MM-DD which matches the format stored in
  // portal_office_daily_activity.date.
  return pacificDateFormatter.format(date);
}

function pacificDaysAgoString(days: number): string {
  return pacificDateString(new Date(Date.now() - days * 24 * 60 * 60 * 1000));
}

// Every Pacific calendar day from `since` to `until` inclusive (both
// formatted as YYYY-MM-DD). Used to back-fill missing days in time-series
// charts so the axis always extends to "today PT" — without this, a chart
// looks "stuck on yesterday" until a host phones home for the new day.
function iteratePacificDates(since: string, until: string): string[] {
  if (since > until) return [];
  const out: string[] = [];
  let cursor = since;
  while (cursor <= until) {
    out.push(cursor);
    const next = new Date(`${cursor}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    cursor = next.toISOString().slice(0, 10);
  }
  return out;
}

function todayPacificString(): string {
  return pacificDateString(new Date());
}

// Convert a YYYY-MM-DD calendar day in Pacific Time into the matching UTC
// instant for that day's start. Used when the chart asks for raw events
// inside a calendar window the operator selected in PT.
function pacificDayStartUtc(yyyyMmDd: string): Date {
  // Build a fake UTC date for the same calendar day, then offset by the
  // Pacific UTC offset for that date (handles DST automatically via Intl).
  const utcMidnight = new Date(`${yyyyMmDd}T00:00:00.000Z`);
  const offsetMinutes = pacificOffsetMinutes(utcMidnight);
  return new Date(utcMidnight.getTime() - offsetMinutes * 60 * 1000);
}

function pacificOffsetMinutes(at: Date): number {
  // Returns the signed offset (e.g. -480 for PST, -420 for PDT) that
  // converts a wall-clock Pacific time into UTC.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ANALYTICS_TZ,
    timeZoneName: "shortOffset",
  }).formatToParts(at);
  const tzPart = parts.find((p) => p.type === "timeZoneName")?.value || "GMT-8";
  const match = tzPart.match(/GMT([+-]\d+)(?::(\d+))?/);
  if (!match) return -480;
  const hours = Number(match[1]);
  const minutes = match[2] ? Number(match[2]) : 0;
  return hours * 60 + Math.sign(hours) * minutes;
}

// portal_audit_events.office_id is NOT NULL (it's an office-scoped audit
// log), but some super-admin routes are platform-wide with no target
// office (e.g. GET /overview). buildSuperAdminAuditEvent correctly models
// that as officeId: null; this sentinel is substituted only at the DB-write
// boundary so the column constraint is satisfied without lying about
// there being a real office involved.
const PLATFORM_WIDE_AUDIT_OFFICE_ID = "00000000-0000-0000-0000-000000000000";

export function createSuperAdminRouter(): Router {
  const router = Router();
  router.use(requireSuperAdmin);

  // HIPAA 164.312(b) — audit controls. Everything past requireSuperAdmin is
  // a super_admin reading or writing another office's data, so log every
  // request that reaches here. Fire-and-forget with a catch: audit logging
  // must never break super-admin functionality, so a DB hiccup here is
  // logged to the console and swallowed rather than surfaced to the client.
  router.use((req, res, next) => {
    const event = buildSuperAdminAuditEvent(req);
    db.insert(portalAuditEvents)
      .values({
        ...event,
        officeId: event.officeId ?? PLATFORM_WIDE_AUDIT_OFFICE_ID,
      })
      .catch((error: any) => {
        console.error("[super-admin] failed to log super_admin_access audit event:", error?.message);
      });
    next();
  });

  // GET /portal/api/super-admin/overview
  // SaaS metrics dashboard — no PHI
  router.get("/overview", async (_req, res) => {
    try {
      const now = new Date();
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
      const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

      // --- Tile 1: Growth ---
      const [officeGrowth] = await db
        .select({
          total: count(),
          newThisMonth: sql<number>`count(*) filter (where ${portalOffices.createdAt} >= ${thisMonthStart})`,
          newLastMonth: sql<number>`count(*) filter (where ${portalOffices.createdAt} >= ${lastMonthStart} and ${portalOffices.createdAt} < ${thisMonthStart})`,
        })
        .from(portalOffices);

      // --- Tile 2: Conversion & Revenue ---
      const [subscriptionStats] = await db
        .select({
          paying: sql<number>`count(*) filter (where ${portalOffices.subscriptionStatus} = 'active')`,
          trialing: sql<number>`count(*) filter (where ${portalOffices.subscriptionStatus} = 'trialing')`,
          canceled: sql<number>`count(*) filter (where ${portalOffices.subscriptionStatus} = 'canceled')`,
        })
        .from(portalOffices);

      const paying = Number(subscriptionStats.paying);
      const trialing = Number(subscriptionStats.trialing);
      const canceled = Number(subscriptionStats.canceled);
      // Conversion = paid / (paid + canceled), excluding current trials
      const conversionDenominator = paying + canceled;
      const conversionRate = conversionDenominator > 0
        ? Math.round((paying / conversionDenominator) * 100)
        : null;

      // --- Tile 3: Churn & Risk ---
      const [churnStats] = await db
        .select({
          pastDue: sql<number>`count(*) filter (where ${portalOffices.subscriptionStatus} = 'past_due')`,
          disabled: sql<number>`count(*) filter (where ${portalOffices.status} = 'DISABLED')`,
          canceled: sql<number>`count(*) filter (where ${portalOffices.subscriptionStatus} = 'canceled')`,
        })
        .from(portalOffices);

      const [staleHosts] = await db
        .select({
          stale: sql<number>`count(*) filter (where ${portalHosts.deactivatedAt} is null and (${portalHosts.lastCheckinAt} < ${fourteenDaysAgo} or ${portalHosts.lastCheckinAt} is null))`,
        })
        .from(portalHosts);

      // --- Tile 4: Engagement ---
      const [hostEngagement] = await db
        .select({
          activeHosts: sql<number>`count(*) filter (where ${portalHosts.deactivatedAt} is null and ${portalHosts.lastCheckinAt} >= ${sevenDaysAgo})`,
          neverActivated: sql<number>`count(*) filter (where ${portalHosts.deactivatedAt} is null and ${portalHosts.lastCheckinAt} is null)`,
        })
        .from(portalHosts);

      // Count offices that have no host at all
      const officesWithHost = await db
        .select({ officeId: portalHosts.officeId })
        .from(portalHosts)
        .where(isNull(portalHosts.deactivatedAt))
        .groupBy(portalHosts.officeId);
      const neverActivatedOffices = officeGrowth.total - officesWithHost.length;

      // Average jobs per office (from host metrics)
      const activeHostMetrics = await db
        .select({ metrics: portalHosts.metrics })
        .from(portalHosts)
        .where(and(
          isNull(portalHosts.deactivatedAt),
          isNotNull(portalHosts.metrics),
        ));

      let totalJobs = 0;
      let hostsWithJobs = 0;
      for (const h of activeHostMetrics) {
        const m = h.metrics as Record<string, any> | null;
        if (m && typeof m.activeJobs === "number") {
          totalJobs += m.activeJobs + (m.archivedJobs || 0);
          hostsWithJobs++;
        }
      }
      const avgJobsPerOffice = hostsWithJobs > 0 ? Math.round(totalJobs / hostsWithJobs) : null;

      res.json({
        growth: {
          total: officeGrowth.total,
          newThisMonth: Number(officeGrowth.newThisMonth),
          newLastMonth: Number(officeGrowth.newLastMonth),
        },
        conversion: {
          paying,
          trialing,
          canceled,
          conversionRate,
        },
        churn: {
          pastDue: Number(churnStats.pastDue),
          staleHosts: Number(staleHosts.stale),
          disabled: Number(churnStats.disabled),
          canceled: Number(churnStats.canceled),
          atRisk: Number(churnStats.pastDue) + Number(staleHosts.stale),
        },
        engagement: {
          activeHosts: Number(hostEngagement.activeHosts),
          neverActivated: neverActivatedOffices,
          avgJobsPerOffice,
        },
      });
    } catch (error: any) {
      console.error("[super-admin] overview error:", error?.message);
      res.status(500).json({ error: "Failed to load overview" });
    }
  });

  // GET /portal/api/super-admin/offices?page=1&limit=50&sort=name&order=asc
  // All offices with host status and metrics — no PHI
  router.get("/offices", async (req, res) => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = (page - 1) * limit;

      // Get all offices with their active host info
      const offices = await db
        .select({
          id: portalOffices.id,
          name: portalOffices.name,
          status: portalOffices.status,
          subscriptionStatus: portalOffices.subscriptionStatus,
          trialEndsAt: portalOffices.trialEndsAt,
          currentPeriodEnd: portalOffices.currentPeriodEnd,
          clientSlots: portalOffices.clientSlots,
          tabletSlots: portalOffices.tabletSlots,
          pricingPhase: portalOffices.pricingPhase,
          monthlyPriceCents: portalOffices.monthlyPriceCents,
          createdAt: portalOffices.createdAt,
          // Active host info (left join)
          hostId: portalHosts.id,
          hostAppVersion: portalHosts.appVersion,
          hostLastCheckinAt: portalHosts.lastCheckinAt,
          hostActivatedAt: portalHosts.activatedAt,
          hostLastSeenIp: portalHosts.lastSeenIp,
          hostMetrics: portalHosts.metrics,
        })
        .from(portalOffices)
        .leftJoin(
          portalHosts,
          and(
            eq(portalHosts.officeId, portalOffices.id),
            isNull(portalHosts.deactivatedAt),
          ),
        )
        .orderBy(desc(portalOffices.createdAt))
        .limit(limit)
        .offset(offset);

      // Get admin counts per office
      const adminCounts = await db
        .select({
          officeId: portalOfficeAdmins.officeId,
          adminCount: count(),
        })
        .from(portalOfficeAdmins)
        .groupBy(portalOfficeAdmins.officeId);

      const adminCountMap = new Map(adminCounts.map((a) => [a.officeId, a.adminCount]));

      // Get 60-day peak connection data to flag over-provisioned offices
      const sixtyDaysAgo = pacificDaysAgoString(60);
      const peakData = await db
        .select({
          officeId: portalOfficeDailyActivity.officeId,
          maxPeakClients: sql<number>`MAX(${portalOfficeDailyActivity.peakClientCount})`,
          maxPeakTablets: sql<number>`MAX(${portalOfficeDailyActivity.peakTabletCount})`,
          daysWithData: sql<number>`COUNT(*)`,
        })
        .from(portalOfficeDailyActivity)
        .where(gte(portalOfficeDailyActivity.date, sixtyDaysAgo))
        .groupBy(portalOfficeDailyActivity.officeId);

      const overProvisionedSet = new Set<string>();
      for (const p of peakData) {
        if (Number(p.daysWithData) < 30) continue;
        const office = offices.find((o) => o.id === p.officeId);
        if (!office) continue;
        if (Number(p.maxPeakClients) < office.clientSlots || Number(p.maxPeakTablets) < office.tabletSlots) {
          overProvisionedSet.add(p.officeId);
        }
      }

      const [{ total }] = await db.select({ total: count() }).from(portalOffices);

      const rows = offices.map((o) => {
        const metrics = (o.hostMetrics && typeof o.hostMetrics === "object") ? o.hostMetrics as Record<string, any> : {};
        return {
          id: o.id,
          name: o.name,
          status: o.status,
          subscriptionStatus: o.subscriptionStatus,
          trialEndsAt: o.trialEndsAt,
          currentPeriodEnd: o.currentPeriodEnd,
          clientSlots: o.clientSlots,
          tabletSlots: o.tabletSlots,
          pricingPhase: o.pricingPhase,
          monthlyPriceCents: o.monthlyPriceCents,
          createdAt: o.createdAt,
          adminCount: adminCountMap.get(o.id) || 0,
          overProvisioned: overProvisionedSet.has(o.id),
          host: o.hostId
            ? {
                id: o.hostId,
                appVersion: o.hostAppVersion,
                lastCheckinAt: o.hostLastCheckinAt,
                activatedAt: o.hostActivatedAt,
                lastSeenIp: o.hostLastSeenIp,
                activeJobs: metrics.activeJobs ?? null,
                archivedJobs: metrics.archivedJobs ?? null,
                totalUsers: metrics.totalUsers ?? null,
                clientCount: metrics.clientCount ?? null,
                tabletCount: metrics.tabletCount ?? null,
                platform: metrics.platform ?? null,
              }
            : null,
        };
      });

      res.json({
        offices: rows,
        pagination: { page, limit, total },
      });
    } catch (error: any) {
      console.error("[super-admin] offices error:", error?.message);
      res.status(500).json({ error: "Failed to load offices" });
    }
  });

  // GET /portal/api/super-admin/offices/:officeId
  // Single office detail: host history, admins, audit events
  router.get("/offices/:officeId", async (req, res) => {
    try {
      const { officeId } = req.params;

      const [office] = await db
        .select()
        .from(portalOffices)
        .where(eq(portalOffices.id, officeId))
        .limit(1);

      if (!office) {
        return res.status(404).json({ error: "Office not found" });
      }

      // All hosts (active and deactivated)
      const hosts = await db
        .select({
          id: portalHosts.id,
          appVersion: portalHosts.appVersion,
          activatedAt: portalHosts.activatedAt,
          lastCheckinAt: portalHosts.lastCheckinAt,
          deactivatedAt: portalHosts.deactivatedAt,
          lastSeenIp: portalHosts.lastSeenIp,
          metrics: portalHosts.metrics,
        })
        .from(portalHosts)
        .where(eq(portalHosts.officeId, officeId))
        .orderBy(desc(portalHosts.activatedAt));

      // Admins (with user email)
      const admins = await db
        .select({
          userId: portalOfficeAdmins.userId,
          role: portalOfficeAdmins.role,
          email: portalUsers.email,
          firstName: portalUsers.firstName,
          lastName: portalUsers.lastName,
        })
        .from(portalOfficeAdmins)
        .innerJoin(portalUsers, eq(portalUsers.id, portalOfficeAdmins.userId))
        .where(eq(portalOfficeAdmins.officeId, officeId));

      // Recent audit events (last 50)
      const auditEvents = await db
        .select()
        .from(portalAuditEvents)
        .where(eq(portalAuditEvents.officeId, officeId))
        .orderBy(desc(portalAuditEvents.createdAt))
        .limit(50);

      res.json({
        office: {
          id: office.id,
          name: office.name,
          status: office.status,
          subscriptionStatus: office.subscriptionStatus,
          trialEndsAt: office.trialEndsAt,
          currentPeriodEnd: office.currentPeriodEnd,
          clientSlots: office.clientSlots,
          tabletSlots: office.tabletSlots,
          pricingPhase: office.pricingPhase,
          monthlyPriceCents: office.monthlyPriceCents,
          createdAt: office.createdAt,
        },
        hosts: hosts.map((h) => {
          const m = (h.metrics && typeof h.metrics === "object") ? h.metrics as Record<string, any> : {};
          return {
            id: h.id,
            appVersion: h.appVersion,
            activatedAt: h.activatedAt,
            lastCheckinAt: h.lastCheckinAt,
            deactivatedAt: h.deactivatedAt,
            lastSeenIp: h.lastSeenIp,
            activeJobs: m.activeJobs ?? null,
            archivedJobs: m.archivedJobs ?? null,
            totalUsers: m.totalUsers ?? null,
            clientCount: m.clientCount ?? null,
            tabletCount: m.tabletCount ?? null,
            platform: m.platform ?? null,
          };
        }),
        admins,
        auditEvents,
      });
    } catch (error: any) {
      console.error("[super-admin] office detail error:", error?.message);
      res.status(500).json({ error: "Failed to load office details" });
    }
  });

  // DEPLOY ORDER: the office_deleted enum value + the portal_audit_events.office_id FK drop must be
  // applied to the prod DB (ALTER TYPE ... ADD VALUE; ALTER TABLE ... DROP CONSTRAINT) BEFORE this
  // code deploys — else this insert throws / the cascade still fires. Apply via explicit ALTER, NOT
  // drizzle-kit push.
  // DELETE /portal/api/super-admin/offices/:officeId
  // Permanently delete an office and all related data
  router.delete("/offices/:officeId", async (req, res) => {
    try {
      const { officeId } = req.params;

      const [office] = await db
        .select({ id: portalOffices.id, name: portalOffices.name })
        .from(portalOffices)
        .where(eq(portalOffices.id, officeId))
        .limit(1);

      if (!office) {
        return res.status(404).json({ error: "Office not found" });
      }

      // Audit trail is retained (HIPAA 164.316) — record the deletion before removing the office,
      // then delete in order: hosts, admins, then office. portal_audit_events.office_id has no FK,
      // so those rows are NOT touched here and survive the office's deletion.
      await db.insert(portalAuditEvents).values({
        officeId,
        eventType: "office_deleted",
        actorUserId: req.session?.portalUserId ?? null,
        metadata: { officeName: office.name },
      });
      await db.delete(portalHosts).where(eq(portalHosts.officeId, officeId));
      await db.delete(portalOfficeAdmins).where(eq(portalOfficeAdmins.officeId, officeId));
      await db.delete(portalOffices).where(eq(portalOffices.id, officeId));

      console.log(`[super-admin] Deleted office "${office.name}" (${officeId})`);
      res.json({ ok: true, deleted: office.name });
    } catch (error: any) {
      console.error("[super-admin] delete office error:", error?.message);
      res.status(500).json({ error: "Failed to delete office" });
    }
  });

  // POST /portal/api/super-admin/offices/:officeId/extend-trial
  // Grant N extra trial days to an office. Also works for expired trials
  // (in which case the new trialEndsAt is computed from now, not the old expiry).
  const extendTrialSchema = z.object({
    days: z.number().int().min(1).max(30),
  });

  router.post("/offices/:officeId/extend-trial", async (req: any, res) => {
    try {
      const { officeId } = req.params;
      const { days } = extendTrialSchema.parse(req.body);

      const [office] = await db
        .select({
          id: portalOffices.id,
          name: portalOffices.name,
          trialEndsAt: portalOffices.trialEndsAt,
          status: portalOffices.status,
        })
        .from(portalOffices)
        .where(eq(portalOffices.id, officeId))
        .limit(1);

      if (!office) {
        return res.status(404).json({ error: "Office not found" });
      }

      const now = new Date();
      const prevTrialEndsAt = office.trialEndsAt;
      const base = prevTrialEndsAt && prevTrialEndsAt.getTime() > now.getTime() ? prevTrialEndsAt : now;
      const newTrialEndsAt = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);

      await db
        .update(portalOffices)
        .set({
          trialEndsAt: newTrialEndsAt,
          // If the office was disabled due to trial expiry, re-enable it. Payment status
          // will be re-evaluated on the next checkin via computePaymentStatus.
          status: office.status === "DISABLED" ? "ACTIVE" : office.status,
        })
        .where(eq(portalOffices.id, officeId));

      await db.insert(portalAuditEvents).values({
        officeId,
        eventType: "trial_extended",
        actorUserId: req.session?.portalUserId ?? null,
        metadata: {
          days,
          previousTrialEndsAt: prevTrialEndsAt ? prevTrialEndsAt.toISOString() : null,
          newTrialEndsAt: newTrialEndsAt.toISOString(),
        },
      });

      console.log(`[super-admin] Extended trial for "${office.name}" (${officeId}) by ${days} days → ${newTrialEndsAt.toISOString()}`);
      res.json({
        ok: true,
        officeName: office.name,
        previousTrialEndsAt: prevTrialEndsAt ? prevTrialEndsAt.toISOString() : null,
        newTrialEndsAt: newTrialEndsAt.toISOString(),
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      console.error("[super-admin] extend trial error:", error?.message);
      res.status(500).json({ error: "Failed to extend trial" });
    }
  });

  // ── Usage Analytics Endpoints ─────────────────────────────────────────

  // GET /portal/api/super-admin/usage/trends?days=30&officeId=xxx
  // Also supports: ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD for custom ranges
  router.get("/usage/trends", async (req, res) => {
    try {
      let since: string;
      let until: string | undefined;
      if (typeof req.query.startDate === "string" && typeof req.query.endDate === "string") {
        since = req.query.startDate;
        until = req.query.endDate;
      } else {
        const days = Math.min(Number(req.query.days) || 30, 365);
        since = pacificDaysAgoString(days);
      }
      const officeId = typeof req.query.officeId === "string" ? req.query.officeId : undefined;

      const conditions = [gte(portalOfficeDailyActivity.date, since)];
      if (until) conditions.push(lte(portalOfficeDailyActivity.date, until));
      if (officeId) conditions.push(eq(portalOfficeDailyActivity.officeId, officeId));

      const rows = await db
        .select({
          date: portalOfficeDailyActivity.date,
          actionCounts: portalOfficeDailyActivity.actionCounts,
          activeUserCount: portalOfficeDailyActivity.activeUserCount,
          sessionCount: portalOfficeDailyActivity.sessionCount,
        })
        .from(portalOfficeDailyActivity)
        .where(and(...conditions))
        .orderBy(portalOfficeDailyActivity.date);

      // Aggregate across offices per day
      const dayMap = new Map<string, { totalActions: number; activeUsers: number; sessions: number }>();
      for (const row of rows) {
        const d = row.date;
        if (!dayMap.has(d)) dayMap.set(d, { totalActions: 0, activeUsers: 0, sessions: 0 });
        const entry = dayMap.get(d)!;
        const counts = (row.actionCounts && typeof row.actionCounts === "object") ? row.actionCounts as Record<string, number> : {};
        for (const v of Object.values(counts)) entry.totalActions += Number(v) || 0;
        entry.activeUsers += row.activeUserCount;
        entry.sessions += row.sessionCount;
      }

      // Back-fill missing days with zeros so the chart axis extends
      // through "today PT" even when no host has checked in yet today.
      const effectiveUntil = until || todayPacificString();
      for (const d of iteratePacificDates(since, effectiveUntil)) {
        if (!dayMap.has(d)) dayMap.set(d, { totalActions: 0, activeUsers: 0, sessions: 0 });
      }

      const trends = Array.from(dayMap.entries())
        .map(([date, data]) => ({ date, ...data }))
        .sort((a, b) => a.date.localeCompare(b.date));

      res.json({ trends });
    } catch (error: any) {
      console.error("[super-admin] usage trends error:", error?.message);
      res.status(500).json({ error: "Failed to load usage trends" });
    }
  });

  // GET /portal/api/super-admin/usage/features?days=30&officeId=xxx
  // Also supports: ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD for custom ranges
  router.get("/usage/features", async (req, res) => {
    try {
      let since: string;
      let until: string | undefined;
      if (typeof req.query.startDate === "string" && typeof req.query.endDate === "string") {
        since = req.query.startDate;
        until = req.query.endDate;
      } else {
        const days = Math.min(Number(req.query.days) || 30, 365);
        since = pacificDaysAgoString(days);
      }
      const officeId = typeof req.query.officeId === "string" ? req.query.officeId : undefined;

      const conditions = [gte(portalOfficeDailyActivity.date, since)];
      if (until) conditions.push(lte(portalOfficeDailyActivity.date, until));
      if (officeId) conditions.push(eq(portalOfficeDailyActivity.officeId, officeId));

      const rows = await db
        .select({ actionCounts: portalOfficeDailyActivity.actionCounts })
        .from(portalOfficeDailyActivity)
        .where(and(...conditions));

      const featureMap = new Map<string, number>();
      for (const row of rows) {
        const counts = (row.actionCounts && typeof row.actionCounts === "object") ? row.actionCounts as Record<string, number> : {};
        for (const [key, val] of Object.entries(counts)) {
          featureMap.set(key, (featureMap.get(key) || 0) + (Number(val) || 0));
        }
      }

      const features = Array.from(featureMap.entries())
        .map(([feature, count]) => ({ feature, count }))
        .sort((a, b) => b.count - a.count);

      res.json({ features });
    } catch (error: any) {
      console.error("[super-admin] feature adoption error:", error?.message);
      res.status(500).json({ error: "Failed to load feature adoption" });
    }
  });

  // GET /portal/api/super-admin/usage/feature-trend?feature=tab_worklist&days=30&officeId=xxx
  // Returns daily trend for a single feature type
  router.get("/usage/feature-trend", async (req, res) => {
    try {
      const feature = typeof req.query.feature === "string" ? req.query.feature : "";
      if (!feature) return res.status(400).json({ error: "feature parameter is required" });

      let since: string;
      let until: string | undefined;
      if (typeof req.query.startDate === "string" && typeof req.query.endDate === "string") {
        since = req.query.startDate;
        until = req.query.endDate;
      } else {
        const days = Math.min(Number(req.query.days) || 30, 365);
        since = pacificDaysAgoString(days);
      }
      const officeId = typeof req.query.officeId === "string" ? req.query.officeId : undefined;

      const conditions = [gte(portalOfficeDailyActivity.date, since)];
      if (until) conditions.push(lte(portalOfficeDailyActivity.date, until));
      if (officeId) conditions.push(eq(portalOfficeDailyActivity.officeId, officeId));

      const rows = await db
        .select({
          date: portalOfficeDailyActivity.date,
          actionCounts: portalOfficeDailyActivity.actionCounts,
        })
        .from(portalOfficeDailyActivity)
        .where(and(...conditions))
        .orderBy(portalOfficeDailyActivity.date);

      const dayMap = new Map<string, number>();
      let totalCount = 0;
      for (const row of rows) {
        const counts = (row.actionCounts && typeof row.actionCounts === "object") ? row.actionCounts as Record<string, number> : {};
        const val = Number(counts[feature]) || 0;
        dayMap.set(row.date, (dayMap.get(row.date) || 0) + val);
        totalCount += val;
      }

      // Back-fill missing days through today PT so the chart axis is continuous.
      const effectiveUntilFt = until || todayPacificString();
      for (const d of iteratePacificDates(since, effectiveUntilFt)) {
        if (!dayMap.has(d)) dayMap.set(d, 0);
      }

      const daily = Array.from(dayMap.entries())
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date));

      res.json({ feature, daily, totalCount, avgDaily: daily.length > 0 ? Math.round(totalCount / daily.length * 100) / 100 : 0 });
    } catch (error: any) {
      console.error("[super-admin] feature trend error:", error?.message);
      res.status(500).json({ error: "Failed to load feature trend" });
    }
  });

  // GET /portal/api/super-admin/usage/activity-by-source?days=30&officeId=xxx
  // Also supports: ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD for custom ranges
  // Returns per-day event counts split by source (app vs tablet) so the
  // super-admin can answer "is anyone actually using the lab tablet?".
  // Sourced from portal_office_raw_events because the daily-activity
  // rollup doesn't carry source attribution.
  router.get("/usage/activity-by-source", async (req, res) => {
    try {
      let since: Date;
      let until: Date | undefined;
      if (typeof req.query.startDate === "string" && typeof req.query.endDate === "string") {
        // Boundaries are calendar days in Pacific Time so the chart matches
        // the operator's wall clock. endDate is inclusive — extend by one
        // PT day so events on that calendar day are captured.
        since = pacificDayStartUtc(req.query.startDate);
        until = new Date(pacificDayStartUtc(req.query.endDate).getTime() + 24 * 60 * 60 * 1000);
      } else {
        const days = Math.min(Number(req.query.days) || 30, 365);
        since = pacificDayStartUtc(pacificDaysAgoString(days));
      }
      const officeId = typeof req.query.officeId === "string" ? req.query.officeId : undefined;

      const conditions = [gte(portalOfficeRawEvents.occurredAt, since)];
      if (until) conditions.push(lte(portalOfficeRawEvents.occurredAt, until));
      if (officeId) conditions.push(eq(portalOfficeRawEvents.officeId, officeId));

      // Postgres date_trunc gets us a clean per-day bucket without pulling
      // millions of rows back into Node just to group them. Bucket by
      // Pacific calendar day so a 9pm PT event on May 1 lands in May 1.
      const rows = await db
        .select({
          date: sql<string>`to_char(date_trunc('day', ${portalOfficeRawEvents.occurredAt} AT TIME ZONE ${ANALYTICS_TZ}), 'YYYY-MM-DD')`,
          source: portalOfficeRawEvents.source,
          count: sql<number>`count(*)::int`,
        })
        .from(portalOfficeRawEvents)
        .where(and(...conditions))
        .groupBy(
          sql`date_trunc('day', ${portalOfficeRawEvents.occurredAt} AT TIME ZONE ${ANALYTICS_TZ})`,
          portalOfficeRawEvents.source,
        )
        .orderBy(sql`date_trunc('day', ${portalOfficeRawEvents.occurredAt} AT TIME ZONE ${ANALYTICS_TZ})`);

      // Pivot into one row per day with `app` and `tablet` columns so the
      // chart on the client can render two stacked series with no extra work.
      const dayMap = new Map<string, { date: string; app: number; tablet: number; total: number }>();
      let totalApp = 0;
      let totalTablet = 0;
      for (const row of rows) {
        const date = String(row.date);
        const src = row.source === "tablet" ? "tablet" : "app";
        const n = Number(row.count) || 0;
        if (!dayMap.has(date)) dayMap.set(date, { date, app: 0, tablet: 0, total: 0 });
        const entry = dayMap.get(date)!;
        entry[src] += n;
        entry.total += n;
        if (src === "tablet") totalTablet += n;
        else totalApp += n;
      }

      // Back-fill missing days so the axis covers the requested range fully,
      // including "today PT" when running off the rolling-N-days default.
      const sinceStr = typeof req.query.startDate === "string"
        ? req.query.startDate
        : pacificDaysAgoString(Math.min(Number(req.query.days) || 30, 365));
      const untilStr = typeof req.query.endDate === "string"
        ? req.query.endDate
        : todayPacificString();
      for (const d of iteratePacificDates(sinceStr, untilStr)) {
        if (!dayMap.has(d)) dayMap.set(d, { date: d, app: 0, tablet: 0, total: 0 });
      }

      const daily = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
      res.json({
        daily,
        totals: { app: totalApp, tablet: totalTablet, total: totalApp + totalTablet },
      });
    } catch (error: any) {
      console.error("[super-admin] activity-by-source error:", error?.message);
      res.status(500).json({ error: "Failed to load activity by source" });
    }
  });

  // GET /portal/api/super-admin/offices/:officeId/usage?days=30
  // Returns daily activity for a single office
  router.get("/offices/:officeId/usage", async (req, res) => {
    try {
      const { officeId } = req.params;
      const days = Math.min(Number(req.query.days) || 30, 90);
      const since = pacificDaysAgoString(days);

      const rows = await db
        .select({
          date: portalOfficeDailyActivity.date,
          actionCounts: portalOfficeDailyActivity.actionCounts,
          activeUserCount: portalOfficeDailyActivity.activeUserCount,
          sessionCount: portalOfficeDailyActivity.sessionCount,
        })
        .from(portalOfficeDailyActivity)
        .where(
          and(
            eq(portalOfficeDailyActivity.officeId, officeId),
            gte(portalOfficeDailyActivity.date, since),
          ),
        )
        .orderBy(portalOfficeDailyActivity.date);

      const activityMap = new Map<string, {
        date: string;
        totalActions: number;
        activeUsers: number;
        sessions: number;
        actions: Record<string, number>;
      }>();
      for (const row of rows) {
        const counts = (row.actionCounts && typeof row.actionCounts === "object") ? row.actionCounts as Record<string, number> : {};
        const totalActions = Object.values(counts).reduce((sum, v) => sum + (Number(v) || 0), 0);
        activityMap.set(row.date, {
          date: row.date,
          totalActions,
          activeUsers: row.activeUserCount,
          sessions: row.sessionCount,
          actions: counts,
        });
      }
      // Back-fill missing days through today PT so the chart is continuous.
      for (const d of iteratePacificDates(since, todayPacificString())) {
        if (!activityMap.has(d)) {
          activityMap.set(d, { date: d, totalActions: 0, activeUsers: 0, sessions: 0, actions: {} });
        }
      }
      const activity = Array.from(activityMap.values()).sort((a, b) => a.date.localeCompare(b.date));

      res.json({ activity });
    } catch (error: any) {
      console.error("[super-admin] office usage error:", error?.message);
      res.status(500).json({ error: "Failed to load office usage" });
    }
  });

  // ── Slot Optimization Endpoint ────────────────────────────────────────

  // GET /portal/api/super-admin/slot-optimization
  // Identifies offices paying for more client/tablet slots than they use (60-day lookback)
  router.get("/slot-optimization", async (req, res) => {
    try {
      const sixtyDaysAgo = pacificDaysAgoString(60);

      // Get peak connection data per office over last 60 days
      const peakRows = await db
        .select({
          officeId: portalOfficeDailyActivity.officeId,
          maxPeakClients: sql<number>`MAX(${portalOfficeDailyActivity.peakClientCount})`,
          maxPeakTablets: sql<number>`MAX(${portalOfficeDailyActivity.peakTabletCount})`,
          daysWithData: sql<number>`COUNT(*)`,
        })
        .from(portalOfficeDailyActivity)
        .where(gte(portalOfficeDailyActivity.date, sixtyDaysAgo))
        .groupBy(portalOfficeDailyActivity.officeId);

      // Get all active offices with their slot counts
      const activeOffices = await db
        .select({
          id: portalOffices.id,
          name: portalOffices.name,
          clientSlots: portalOffices.clientSlots,
          tabletSlots: portalOffices.tabletSlots,
          monthlyPriceCents: portalOffices.monthlyPriceCents,
          subscriptionStatus: portalOffices.subscriptionStatus,
        })
        .from(portalOffices)
        .where(eq(portalOffices.subscriptionStatus, "active"));

      const officeMap = new Map(activeOffices.map((o) => [o.id, o]));

      const flaggedOffices: Array<{
        officeId: string;
        officeName: string;
        clientSlots: number;
        tabletSlots: number;
        recommendedClientSlots: number;
        recommendedTabletSlots: number;
        maxPeakClients: number;
        maxPeakTablets: number;
        daysWithData: number;
        monthlySavingsCents: number;
      }> = [];

      for (const p of peakRows) {
        const office = officeMap.get(p.officeId);
        if (!office) continue;
        const days = Number(p.daysWithData);
        if (days < 30) continue;

        const maxClients = Number(p.maxPeakClients);
        const maxTablets = Number(p.maxPeakTablets);
        const clientOver = maxClients < office.clientSlots;
        const tabletOver = maxTablets < office.tabletSlots;

        if (!clientOver && !tabletOver) continue;

        const recommendedClientSlots = Math.max(maxClients, 1); // base plan includes 1
        const recommendedTabletSlots = maxTablets;
        const excessClients = clientOver ? office.clientSlots - recommendedClientSlots : 0;
        const excessTablets = tabletOver ? office.tabletSlots - recommendedTabletSlots : 0;
        const savingsCents = (excessClients + excessTablets) * 1000; // $10/slot

        flaggedOffices.push({
          officeId: office.id,
          officeName: office.name,
          clientSlots: office.clientSlots,
          tabletSlots: office.tabletSlots,
          recommendedClientSlots,
          recommendedTabletSlots,
          maxPeakClients: maxClients,
          maxPeakTablets: maxTablets,
          daysWithData: days,
          monthlySavingsCents: savingsCents,
        });
      }

      // Sort by savings descending
      flaggedOffices.sort((a, b) => b.monthlySavingsCents - a.monthlySavingsCents);

      const totalSavings = flaggedOffices.reduce((sum, o) => sum + o.monthlySavingsCents, 0);

      res.json({
        summary: {
          totalOfficesFlagged: flaggedOffices.length,
          totalMonthlySavingsCents: totalSavings,
        },
        offices: flaggedOffices,
      });
    } catch (error: any) {
      console.error("[super-admin] slot optimization error:", error?.message);
      res.status(500).json({ error: "Failed to load slot optimization data" });
    }
  });

  // ── Raw Events Endpoint ──────────────────────────────────────────────

  // GET /portal/api/super-admin/offices/:officeId/raw-events?days=7&eventType=tab_%
  // Returns raw usage events for a specific office (filterable)
  router.get("/offices/:officeId/raw-events", async (req, res) => {
    try {
      const { officeId } = req.params;
      const days = Math.min(Number(req.query.days) || 7, 30);
      const eventType = typeof req.query.eventType === "string" ? req.query.eventType : undefined;
      const limit = Math.min(Number(req.query.limit) || 1000, 5000);
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const conditions = [
        eq(portalOfficeRawEvents.officeId, officeId),
        gte(portalOfficeRawEvents.occurredAt, since),
      ];
      if (eventType) {
        // Support SQL LIKE patterns (e.g., "tab_%" for all tab events)
        conditions.push(like(portalOfficeRawEvents.eventType, eventType));
      }

      const events = await db
        .select({
          id: portalOfficeRawEvents.id,
          userIdHash: portalOfficeRawEvents.userIdHash,
          eventType: portalOfficeRawEvents.eventType,
          metadata: portalOfficeRawEvents.metadata,
          occurredAt: portalOfficeRawEvents.occurredAt,
        })
        .from(portalOfficeRawEvents)
        .where(and(...conditions))
        .orderBy(asc(portalOfficeRawEvents.occurredAt))
        .limit(limit);

      // Get total count for pagination awareness
      const [{ total }] = await db
        .select({ total: count() })
        .from(portalOfficeRawEvents)
        .where(and(...conditions));

      res.json({ events, total });
    } catch (error: any) {
      console.error("[super-admin] raw events error:", error?.message);
      res.status(500).json({ error: "Failed to load raw events" });
    }
  });

  // ── Job Volume Endpoint ──────────────────────────────────────────────

  // GET /portal/api/super-admin/usage/job-volume?days=30&officeId=xxx
  // Also supports: ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD for custom ranges
  router.get("/usage/job-volume", async (req, res) => {
    try {
      let since: string;
      let until: string | undefined;
      if (typeof req.query.startDate === "string" && typeof req.query.endDate === "string") {
        since = req.query.startDate;
        until = req.query.endDate;
      } else {
        const days = Math.min(Number(req.query.days) || 30, 365);
        since = pacificDaysAgoString(days);
      }
      const officeId = typeof req.query.officeId === "string" ? req.query.officeId : undefined;

      const conditions = [gte(portalOfficeDailyActivity.date, since)];
      if (until) conditions.push(lte(portalOfficeDailyActivity.date, until));
      if (officeId) conditions.push(eq(portalOfficeDailyActivity.officeId, officeId));

      const rows = await db
        .select({
          date: portalOfficeDailyActivity.date,
          officeId: portalOfficeDailyActivity.officeId,
          actionCounts: portalOfficeDailyActivity.actionCounts,
        })
        .from(portalOfficeDailyActivity)
        .where(and(...conditions))
        .orderBy(portalOfficeDailyActivity.date);

      // Extract job_created from actionCounts for each day
      const dayMap = new Map<string, number>();
      const perOffice = new Map<string, Map<string, number>>();

      for (const row of rows) {
        const counts = (row.actionCounts && typeof row.actionCounts === "object") ? row.actionCounts as Record<string, number> : {};
        const jobsCreated = Number(counts.job_created) || 0;

        // Aggregate by day
        dayMap.set(row.date, (dayMap.get(row.date) || 0) + jobsCreated);

        // Per-office breakdown
        if (!perOffice.has(row.officeId)) perOffice.set(row.officeId, new Map());
        const officeMap = perOffice.get(row.officeId)!;
        officeMap.set(row.date, (officeMap.get(row.date) || 0) + jobsCreated);
      }

      // Get office names for the legend
      const officeIds = Array.from(perOffice.keys());
      const officeNames = new Map<string, string>();
      if (officeIds.length > 0) {
        const offices = await db
          .select({ id: portalOffices.id, name: portalOffices.name })
          .from(portalOffices);
        for (const o of offices) officeNames.set(o.id, o.name);
      }

      // Back-fill missing days through today PT so the axis is continuous.
      const effectiveUntilJv = until || todayPacificString();
      for (const d of iteratePacificDates(since, effectiveUntilJv)) {
        if (!dayMap.has(d)) dayMap.set(d, 0);
      }

      const daily = Array.from(dayMap.entries())
        .map(([date, total]) => ({ date, total }))
        .sort((a, b) => a.date.localeCompare(b.date));

      const totalJobs = daily.reduce((sum, d) => sum + d.total, 0);

      const byOffice = officeIds.map((oid) => ({
        officeId: oid,
        officeName: officeNames.get(oid) || "Unknown",
        total: Array.from(perOffice.get(oid)!.values()).reduce((s, v) => s + v, 0),
      })).sort((a, b) => b.total - a.total);

      res.json({ daily, totalJobs, byOffice });
    } catch (error: any) {
      console.error("[super-admin] job volume error:", error?.message);
      res.status(500).json({ error: "Failed to load job volume data" });
    }
  });

  return router;
}
