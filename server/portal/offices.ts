import { Router } from "express";
import { randomBytes } from "crypto";
import { z } from "zod";
import { db } from "../db";
import { portalOffices, portalOfficeAdmins, portalActivationCodes, portalHosts } from "@shared/schema";
import { eq, and, isNull, desc } from "drizzle-orm";
import { portalAuthMiddleware } from "./auth";

const createOfficeSchema = z.object({
  name: z.string().min(2, "Full office name is required"),
  address: z.string().min(10, "Full address is required"),
  phone: z.string().refine((val) => val.replace(/\D/g, "").length === 10, {
    message: "Valid 10-digit US phone number is required",
  }),
});

function generateActivationCode(): string {
  return randomBytes(16).toString("base64url");
}

export function createPortalOfficesRouter(): Router {
  const router = Router();

  router.use(portalAuthMiddleware);

  router.post("/", async (req, res) => {
    try {
      const data = createOfficeSchema.parse(req.body);
      const userId = req.session.portalUserId!;

      const [office] = await db.insert(portalOffices).values({
        name: data.name,
        address: data.address,
        phone: data.phone,
      }).returning();

      await db.insert(portalOfficeAdmins).values({
        officeId: office.id,
        userId,
        role: "owner",
      });

      const code = generateActivationCode();
      await db.insert(portalActivationCodes).values({
        officeId: office.id,
        code,
      });

      res.status(201).json(office);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  router.get("/", async (req, res) => {
    try {
      const userId = req.session.portalUserId!;

      const adminRecords = await db.select()
        .from(portalOfficeAdmins)
        .where(eq(portalOfficeAdmins.userId, userId));

      if (adminRecords.length === 0) {
        return res.json([]);
      }

      const officeIds = adminRecords.map(a => a.officeId);
      const officeList = [];
      for (const oid of officeIds) {
        const [office] = await db.select().from(portalOffices).where(eq(portalOffices.id, oid));
        if (office) officeList.push(office);
      }

      res.json(officeList);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  router.get("/:officeId", async (req, res) => {
    try {
      const userId = req.session.portalUserId!;
      const { officeId } = req.params;

      const [admin] = await db.select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.userId, userId)));

      if (!admin) {
        return res.status(403).json({ error: "Not authorized for this office" });
      }

      const [office] = await db.select().from(portalOffices).where(eq(portalOffices.id, officeId));
      if (!office) return res.status(404).json({ error: "Office not found" });

      const [activationCode] = await db.select()
        .from(portalActivationCodes)
        .where(eq(portalActivationCodes.officeId, officeId))
        .orderBy(desc(portalActivationCodes.createdAt))
        .limit(1);

      const [activeHost] = await db.select()
        .from(portalHosts)
        .where(and(eq(portalHosts.officeId, officeId), isNull(portalHosts.deactivatedAt)));

      res.json({
        office,
        activationCode: activationCode?.code || null,
        host: activeHost ? {
          installationId: activeHost.installationId,
          hostFingerprint256: activeHost.hostFingerprint256,
          activatedAt: activeHost.activatedAt,
          lastCheckinAt: activeHost.lastCheckinAt,
          appVersion: activeHost.appVersion,
        } : null,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  router.post("/:officeId/toggle-status", async (req, res) => {
    try {
      const userId = req.session.portalUserId!;
      const { officeId } = req.params;

      const [admin] = await db.select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.userId, userId)));

      if (!admin) return res.status(403).json({ error: "Not authorized" });

      const [office] = await db.select().from(portalOffices).where(eq(portalOffices.id, officeId));
      if (!office) return res.status(404).json({ error: "Office not found" });

      const newStatus = office.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
      const [updated] = await db.update(portalOffices)
        .set({ status: newStatus })
        .where(eq(portalOffices.id, officeId))
        .returning();

      res.json(updated);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  router.post("/:officeId/replace-host", async (req, res) => {
    try {
      const userId = req.session.portalUserId!;
      const { officeId } = req.params;

      const [admin] = await db.select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.userId, userId)));

      if (!admin) return res.status(403).json({ error: "Not authorized" });

      await db.update(portalHosts)
        .set({ deactivatedAt: new Date() })
        .where(and(eq(portalHosts.officeId, officeId), isNull(portalHosts.deactivatedAt)));

      res.json({ ok: true, message: "Host deactivated. A new Host can now activate using the activation code." });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
