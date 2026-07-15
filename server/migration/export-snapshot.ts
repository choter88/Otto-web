import { Router } from "express";
import { db } from "../db";
import { offices, jobs, archivedJobs, users, jobComments, jobStatusHistory, notificationRules, adminAuditLogs } from "@shared/schema";
import { eq, inArray } from "drizzle-orm";
import { logPhiAccess } from "../phi-read-audit";

function sanitizeForEmail(id: string): string {
  return id.replace(/[^a-zA-Z0-9-]/g, "-");
}

function validateSnapshot(snapshot: any): void {
  if (snapshot.format !== "otto-snapshot") {
    throw new Error("Invalid snapshot format: expected 'otto-snapshot'");
  }
  if (snapshot.version !== 1) {
    throw new Error("Invalid snapshot version: expected 1");
  }
  if (!snapshot.office || typeof snapshot.office !== "object" || !snapshot.office.id || !snapshot.office.name) {
    throw new Error("Invalid snapshot: office must be an object with non-empty id and name");
  }

  const requiredArrays = ["users", "jobs", "archivedJobs", "jobComments", "commentReads", "jobFlags", "jobStatusHistory", "notificationRules"];
  for (const key of requiredArrays) {
    if (!Array.isArray(snapshot[key])) {
      throw new Error(`Invalid snapshot: '${key}' must be an array`);
    }
  }

  const userIds = new Set<string>();
  const userEmails = new Set<string>();
  for (const user of snapshot.users) {
    if (!user.id || !user.email || !user.password || !user.firstName || !user.lastName) {
      throw new Error("Invalid snapshot: each user must have non-empty id, email, password, firstName, lastName");
    }
    if (userIds.has(user.id)) {
      throw new Error("Invalid snapshot: duplicate user id detected");
    }
    if (userEmails.has(user.email)) {
      throw new Error("Invalid snapshot: duplicate user email detected");
    }
    userIds.add(user.id);
    userEmails.add(user.email);
  }

  const jobIds = new Set<string>();
  const jobOrderIds = new Set<string>();
  for (const job of snapshot.jobs) {
    if (!job.id || !job.orderId || !job.jobType || !job.orderDestination) {
      throw new Error("Invalid snapshot: each job must have non-empty id, orderId, jobType, orderDestination");
    }
    if (job.patientFirstName === undefined || job.patientFirstName === null || job.patientLastName === undefined || job.patientLastName === null) {
      throw new Error("Invalid snapshot: each job must have patientFirstName and patientLastName present");
    }
    if (jobIds.has(job.id)) {
      throw new Error("Invalid snapshot: duplicate job id detected");
    }
    if (jobOrderIds.has(job.orderId)) {
      throw new Error("Invalid snapshot: duplicate job orderId detected");
    }
    if (job.createdBy && !userIds.has(job.createdBy)) {
      throw new Error("Invalid snapshot: job createdBy references non-existent user");
    }
    jobIds.add(job.id);
    jobOrderIds.add(job.orderId);
  }

  for (const job of snapshot.jobs) {
    if (job.originalJobId && !jobIds.has(job.originalJobId)) {
      throw new Error("Invalid snapshot: job originalJobId references non-existent job");
    }
  }

  const archivedJobIds = new Set<string>();
  for (const job of snapshot.archivedJobs) {
    if (!job.id || !job.orderId || !job.jobType || !job.finalStatus || !job.orderDestination) {
      throw new Error("Invalid snapshot: each archived job must have non-empty id, orderId, jobType, finalStatus, orderDestination");
    }
    if (job.patientFirstName === undefined || job.patientFirstName === null || job.patientLastName === undefined || job.patientLastName === null) {
      throw new Error("Invalid snapshot: each archived job must have patientFirstName and patientLastName present");
    }
    if (!job.originalCreatedAt) {
      throw new Error("Invalid snapshot: each archived job must have originalCreatedAt present");
    }
    if (archivedJobIds.has(job.id)) {
      throw new Error("Invalid snapshot: duplicate archived job id detected");
    }
    if (job.createdBy && !userIds.has(job.createdBy)) {
      throw new Error("Invalid snapshot: archived job createdBy references non-existent user");
    }
    archivedJobIds.add(job.id);
  }

  for (const comment of snapshot.jobComments) {
    if (!comment.id || !comment.jobId || !comment.authorId || !comment.content) {
      throw new Error("Invalid snapshot: each comment must have non-empty id, jobId, authorId, content");
    }
    if (!jobIds.has(comment.jobId)) {
      throw new Error("Invalid snapshot: comment jobId references non-existent active job");
    }
    if (!userIds.has(comment.authorId)) {
      throw new Error("Invalid snapshot: comment authorId references non-existent user");
    }
  }

  for (const entry of snapshot.jobStatusHistory) {
    if (!entry.id || !entry.jobId || !entry.newStatus || !entry.changedBy) {
      throw new Error("Invalid snapshot: each status history entry must have non-empty id, jobId, newStatus, changedBy");
    }
    if (!jobIds.has(entry.jobId)) {
      throw new Error("Invalid snapshot: status history jobId references non-existent active job");
    }
    if (!userIds.has(entry.changedBy)) {
      throw new Error("Invalid snapshot: status history changedBy references non-existent user");
    }
  }

  for (const rule of snapshot.notificationRules) {
    if (!rule.id || !rule.status || !Number.isFinite(rule.maxDays)) {
      throw new Error("Invalid snapshot: each notification rule must have non-empty id, status, and finite maxDays");
    }
  }
}

export function createExportSnapshotRouter(): Router {
  const router = Router();

  router.get("/export-snapshot", async (req, res) => {
    try {
      if (!req.isAuthenticated()) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = req.user as any;
      if (!user.officeId) {
        return res.status(400).json({ error: "No office associated" });
      }

      if (user.role !== "owner" && user.role !== "manager") {
        return res.status(403).json({ error: "Forbidden: owner or manager role required" });
      }

      const officeId = user.officeId;

      const [office] = await db.select().from(offices).where(eq(offices.id, officeId)).limit(1);
      if (!office) {
        return res.status(404).json({ error: "Office not found" });
      }

      const activeJobs = await db.select().from(jobs).where(eq(jobs.officeId, officeId));
      const archived = await db.select().from(archivedJobs).where(eq(archivedJobs.officeId, officeId));

      const activeJobIds = activeJobs.map((j) => j.id);

      let comments: any[] = [];
      let history: any[] = [];
      if (activeJobIds.length > 0) {
        comments = await db.select().from(jobComments).where(inArray(jobComments.jobId, activeJobIds));
        history = await db.select().from(jobStatusHistory).where(inArray(jobStatusHistory.jobId, activeJobIds));
      }

      const rules = await db.select().from(notificationRules).where(eq(notificationRules.officeId, officeId));

      const referencedUserIds = new Set<string>();
      for (const job of activeJobs) {
        if (job.createdBy) referencedUserIds.add(job.createdBy);
      }
      for (const job of archived) {
        if (job.createdBy) referencedUserIds.add(job.createdBy);
      }
      for (const comment of comments) {
        referencedUserIds.add(comment.authorId);
      }
      for (const entry of history) {
        referencedUserIds.add(entry.changedBy);
      }

      const referencedIds = Array.from(referencedUserIds);
      let foundUsers: any[] = [];
      if (referencedIds.length > 0) {
        foundUsers = await db.select().from(users).where(inArray(users.id, referencedIds));
      }

      const foundUserMap = new Map<string, any>();
      for (const u of foundUsers) {
        foundUserMap.set(u.id, u);
      }

      const snapshotUsers = referencedIds.map((id) => {
        const u = foundUserMap.get(id);
        if (u) {
          return {
            id: u.id,
            email: `legacy+${sanitizeForEmail(u.id)}@otto.local`,
            password: "LEGACY_IDENTITY_NO_LOGIN",
            firstName: u.firstName || "Unknown",
            lastName: u.lastName || "User",
            role: "view_only",
            createdAt: u.createdAt?.toISOString() || null,
            updatedAt: u.updatedAt?.toISOString() || null,
          };
        }
        return {
          id,
          email: `legacy+${sanitizeForEmail(id)}@otto.local`,
          password: "LEGACY_IDENTITY_NO_LOGIN",
          firstName: "Unknown",
          lastName: "User",
          role: "view_only",
          createdAt: null,
          updatedAt: null,
        };
      });

      const snapshotOffice = {
        id: office.id,
        name: office.name,
        address: office.address || null,
        phone: office.phone || null,
        email: office.email || null,
        enabled: office.enabled,
        settings: office.settings || {},
        createdAt: office.createdAt?.toISOString() || null,
        updatedAt: office.updatedAt?.toISOString() || null,
      };

      const snapshotJobs = activeJobs.map((job) => ({
        id: job.id,
        orderId: job.orderId,
        patientFirstName: job.patientFirstInitial || "",
        patientFirstInitial: job.patientFirstInitial || "",
        patientLastName: job.patientLastName || "",
        trayNumber: job.trayNumber || null,
        phone: job.phone || null,
        jobType: job.jobType,
        status: job.status,
        orderDestination: job.orderDestination,
        createdBy: job.createdBy || null,
        statusChangedAt: job.statusChangedAt?.toISOString() || null,
        customColumnValues: job.customColumnValues || {},
        isRedoJob: job.isRedoJob || false,
        originalJobId: job.originalJobId || null,
        notes: job.notes || null,
        createdAt: job.createdAt?.toISOString() || null,
        updatedAt: job.updatedAt?.toISOString() || null,
      }));

      const snapshotArchivedJobs = archived.map((job) => ({
        id: job.id,
        orderId: job.orderId,
        patientFirstName: job.patientFirstInitial || "",
        patientFirstInitial: job.patientFirstInitial || "",
        patientLastName: job.patientLastName || "",
        trayNumber: job.trayNumber || null,
        phone: job.phone || null,
        jobType: job.jobType,
        finalStatus: job.finalStatus,
        previousStatus: job.previousStatus || null,
        orderDestination: job.orderDestination,
        createdBy: job.createdBy || null,
        originalCreatedAt: job.originalCreatedAt?.toISOString() || new Date().toISOString(),
        archivedAt: job.archivedAt?.toISOString() || null,
        customColumnValues: job.customColumnValues || {},
        isRedoJob: job.isRedoJob || false,
        originalJobId: job.originalJobId || null,
        notes: job.notes || null,
      }));

      const snapshotComments = comments.map((comment) => ({
        id: comment.id,
        jobId: comment.jobId,
        authorId: comment.authorId,
        content: comment.content,
        isOverdueComment: comment.isOverdueComment || false,
        createdAt: comment.createdAt?.toISOString() || null,
      }));

      const snapshotHistory = history.map((entry) => ({
        id: entry.id,
        jobId: entry.jobId,
        oldStatus: entry.oldStatus || null,
        newStatus: entry.newStatus,
        changedBy: entry.changedBy,
        changedAt: entry.changedAt?.toISOString() || null,
      }));

      const snapshotRules = rules.map((rule) => ({
        id: rule.id,
        status: rule.status,
        maxDays: rule.maxDays,
        enabled: rule.enabled,
        notifyRoles: rule.notifyRoles || [],
        notifyUsers: rule.notifyUsers || [],
        createdAt: rule.createdAt?.toISOString() || null,
      }));

      const snapshot = {
        format: "otto-snapshot",
        version: 1,
        exportedAt: new Date().toISOString(),
        office: snapshotOffice,
        users: snapshotUsers,
        jobs: snapshotJobs,
        archivedJobs: snapshotArchivedJobs,
        jobComments: snapshotComments,
        commentReads: [],
        jobFlags: [],
        jobStatusHistory: snapshotHistory,
        notificationRules: snapshotRules,
      };

      validateSnapshot(snapshot);

      await db.insert(adminAuditLogs).values({
        adminId: req.user!.id,
        action: "export_snapshot",
        targetType: "office",
        targetId: officeId,
        metadata: {
          users: snapshotUsers.length,
          jobs: snapshotJobs.length,
          archivedJobs: snapshotArchivedJobs.length,
          comments: snapshotComments.length,
          statusHistory: snapshotHistory.length,
          notificationRules: snapshotRules.length,
        },
      });

      // Log PHI access (HIPAA 164.312(b)) — this route exports an entire
      // office's PHI (patients, jobs, comments) as a downloadable file, so
      // it must be recorded in phi_access_logs, not just admin_audit_logs.
      await logPhiAccess(req, "export", "office_snapshot", officeId, undefined, {
        users: snapshotUsers.length,
        jobs: snapshotJobs.length,
        archivedJobs: snapshotArchivedJobs.length,
        comments: snapshotComments.length,
      });

      const slug = office.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", `attachment; filename="otto-snapshot-${slug}-${dateStr}.otto-snapshot.json"`);
      res.setHeader("Cache-Control", "no-store");
      res.json(snapshot);
    } catch (error: any) {
      console.error("Export snapshot error:", error);
      res.status(500).json({ error: error.message || "Failed to export snapshot" });
    }
  });

  return router;
}
