import { Router } from "express";
import { db } from "../db";
import {
  portalOffices,
  portalHosts,
  portalOfficeAdmins,
  portalUsers,
  portalAuditEvents,
  portalFeedback,
} from "@shared/schema";
import { and, count, desc, eq, gte, isNull, isNotNull, sql } from "drizzle-orm";
import { requireSuperAdmin } from "./auth";

export function createSuperAdminRouter(): Router {
  const router = Router();
  router.use(requireSuperAdmin);

  // GET /portal/api/super-admin/overview
  // Aggregate platform stats — no PHI
  router.get("/overview", async (_req, res) => {
    try {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      const [officeStats] = await db
        .select({
          total: count(),
          active: sql<number>`count(*) filter (where ${portalOffices.status} = 'ACTIVE')`,
          trialing: sql<number>`count(*) filter (where ${portalOffices.subscriptionStatus} = 'trialing')`,
          activeSubscription: sql<number>`count(*) filter (where ${portalOffices.subscriptionStatus} = 'active')`,
          pastDue: sql<number>`count(*) filter (where ${portalOffices.subscriptionStatus} = 'past_due')`,
        })
        .from(portalOffices);

      const [hostStats] = await db
        .select({
          totalActive: sql<number>`count(*) filter (where ${portalHosts.deactivatedAt} is null)`,
          recentCheckin: sql<number>`count(*) filter (where ${portalHosts.deactivatedAt} is null and ${portalHosts.lastCheckinAt} >= ${sevenDaysAgo})`,
          stale: sql<number>`count(*) filter (where ${portalHosts.deactivatedAt} is null and (${portalHosts.lastCheckinAt} < ${sevenDaysAgo} or ${portalHosts.lastCheckinAt} is null))`,
        })
        .from(portalHosts);

      const [feedbackStats] = await db
        .select({ total: count() })
        .from(portalFeedback);

      res.json({
        offices: {
          total: officeStats.total,
          active: Number(officeStats.active),
          subscriptions: {
            trialing: Number(officeStats.trialing),
            active: Number(officeStats.activeSubscription),
            pastDue: Number(officeStats.pastDue),
          },
        },
        hosts: {
          totalActive: Number(hostStats.totalActive),
          recentCheckin: Number(hostStats.recentCheckin),
          stale: Number(hostStats.stale),
        },
        feedback: {
          total: feedbackStats.total,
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
          createdAt: o.createdAt,
          adminCount: adminCountMap.get(o.id) || 0,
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

      // Delete in order: audit events, hosts, admins, then office
      await db.delete(portalAuditEvents).where(eq(portalAuditEvents.officeId, officeId));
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

  return router;
}
