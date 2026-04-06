import { Router } from "express";
import { randomBytes } from "crypto";
import { z } from "zod";
import { db } from "../db";
import { portalOffices, portalOfficeAdmins, portalActivationCodes, portalDesktopClaims, portalHosts, portalUsers } from "@shared/schema";
import { eq, and, isNull, desc, sql } from "drizzle-orm";
import { portalAuthMiddleware } from "./auth";
import { determinePricingPhase, calculateMonthlyPrice } from "./pricing";

const createOfficeSchema = z.object({
  name: z.string().min(2, "Full office name is required"),
  address: z.string().min(10, "Full address is required"),
  phone: z.string().refine((val) => val.replace(/\D/g, "").length === 10, {
    message: "Valid 10-digit US phone number is required",
  }),
  email: z.string().email("Valid email is required").optional(),
});

const addAdminSchema = z.object({
  email: z.string().email("Valid email is required"),
});

const ACTIVATION_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateActivationCode(): string {
  const bytes = randomBytes(16);
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let chunk = "";
    for (let i = 0; i < 4; i++) {
      chunk += ACTIVATION_CODE_ALPHABET[bytes[g * 4 + i] % ACTIVATION_CODE_ALPHABET.length];
    }
    groups.push(chunk);
  }
  return groups.join("-");
}

export function createPortalOfficesRouter(): Router {
  const router = Router();

  router.use(portalAuthMiddleware);

  router.post("/", async (req, res) => {
    try {
      const data = createOfficeSchema.parse(req.body);
      const userId = req.session.portalUserId!;

      // Count existing offices to determine pricing phase
      const [{ count: officeCount }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(portalOffices);

      const pricingPhase = determinePricingPhase(officeCount);
      const defaultClientSlots = 1;
      const defaultTabletSlots = 0;
      const monthlyPriceCents = calculateMonthlyPrice(defaultClientSlots, defaultTabletSlots, pricingPhase);

      const [office] = await db.insert(portalOffices).values({
        name: data.name,
        address: data.address,
        phone: data.phone,
        email: data.email || null,
        pricingPhase,
        pricingLockedAt: new Date(),
        clientSlots: defaultClientSlots,
        tabletSlots: defaultTabletSlots,
        monthlyPriceCents,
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

      const [latestClaim] = await db.select({
        id: portalDesktopClaims.id,
        tokenLast4: portalDesktopClaims.tokenLast4,
        status: portalDesktopClaims.status,
        purpose: portalDesktopClaims.purpose,
        expiresAt: portalDesktopClaims.expiresAt,
        consumedAt: portalDesktopClaims.consumedAt,
        createdAt: portalDesktopClaims.createdAt,
      })
        .from(portalDesktopClaims)
        .where(eq(portalDesktopClaims.officeId, officeId))
        .orderBy(desc(portalDesktopClaims.createdAt))
        .limit(1);

      const [activeHost] = await db.select()
        .from(portalHosts)
        .where(and(eq(portalHosts.officeId, officeId), isNull(portalHosts.deactivatedAt)));

      const admins = await db.select({
        id: portalOfficeAdmins.id,
        role: portalOfficeAdmins.role,
        userId: portalOfficeAdmins.userId,
        email: portalUsers.email,
        createdAt: portalOfficeAdmins.createdAt,
      })
        .from(portalOfficeAdmins)
        .innerJoin(portalUsers, eq(portalOfficeAdmins.userId, portalUsers.id))
        .where(eq(portalOfficeAdmins.officeId, officeId));

      res.json({
        office,
        activationCode: activationCode?.code || null,
        latestClaim: latestClaim ? {
          id: latestClaim.id,
          tokenLast4: latestClaim.tokenLast4,
          status: latestClaim.status,
          purpose: latestClaim.purpose,
          expiresAt: latestClaim.expiresAt,
          consumedAt: latestClaim.consumedAt,
          createdAt: latestClaim.createdAt,
        } : null,
        host: activeHost ? {
          installationId: activeHost.installationId,
          hostFingerprint256: activeHost.hostFingerprint256,
          activatedAt: activeHost.activatedAt,
          lastCheckinAt: activeHost.lastCheckinAt,
          appVersion: activeHost.appVersion,
          lastSeenIp: activeHost.lastSeenIp,
        } : null,
        admins,
        currentAdminRole: admin.role,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  router.get("/:officeId/host-connection", async (req, res) => {
    try {
      const userId = req.session.portalUserId!;
      const { officeId } = req.params;

      const [admin] = await db.select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.userId, userId)))
        .limit(1);

      if (!admin || !["owner", "admin"].includes(admin.role)) {
        return res.status(403).json({ error: "Not authorized" });
      }

      const [office] = await db.select({ id: portalOffices.id, name: portalOffices.name })
        .from(portalOffices)
        .where(eq(portalOffices.id, officeId))
        .limit(1);

      if (!office) {
        return res.status(404).json({ error: "Office not found" });
      }

      const [activeHost] = await db.select({
        localAddresses: portalHosts.localAddresses,
        pairingCode: portalHosts.pairingCode,
        tlsFingerprint256: portalHosts.tlsFingerprint256,
        connectionInfoUpdatedAt: portalHosts.connectionInfoUpdatedAt,
        lastCheckinAt: portalHosts.lastCheckinAt,
      })
        .from(portalHosts)
        .where(and(eq(portalHosts.officeId, officeId), isNull(portalHosts.deactivatedAt)))
        .limit(1);

      if (!activeHost || !activeHost.localAddresses) {
        return res.json({ officeId: office.id, officeName: office.name, host: null });
      }

      const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
      const stale = activeHost.connectionInfoUpdatedAt
        ? (Date.now() - new Date(activeHost.connectionInfoUpdatedAt).getTime()) > SEVEN_DAYS_MS
        : true;

      res.json({
        officeId: office.id,
        officeName: office.name,
        host: {
          localAddresses: activeHost.localAddresses,
          pairingCode: activeHost.pairingCode,
          tlsFingerprint256: activeHost.tlsFingerprint256,
          lastCheckinAt: activeHost.lastCheckinAt,
          stale,
        },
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

  router.post("/:officeId/regenerate-code", async (req, res) => {
    try {
      const userId = req.session.portalUserId!;
      const { officeId } = req.params;

      const [admin] = await db.select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.userId, userId)));

      if (!admin || admin.role !== "owner") {
        return res.status(403).json({ error: "Only the office owner can regenerate activation codes" });
      }

      const code = generateActivationCode();
      await db.insert(portalActivationCodes).values({
        officeId,
        code,
      });

      res.json({ ok: true, code });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  router.post("/:officeId/admins", async (req, res) => {
    try {
      const userId = req.session.portalUserId!;
      const { officeId } = req.params;

      const [admin] = await db.select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.userId, userId)));

      if (!admin || admin.role !== "owner") {
        return res.status(403).json({ error: "Only the office owner can add admins" });
      }

      const data = addAdminSchema.parse(req.body);

      const [targetUser] = await db.select()
        .from(portalUsers)
        .where(eq(portalUsers.email, data.email.toLowerCase()))
        .limit(1);

      if (!targetUser) {
        return res.status(404).json({ error: "No portal account found for that email. They need to sign up at /portal first." });
      }

      const [existingAdmin] = await db.select()
        .from(portalOfficeAdmins)
        .where(and(
          eq(portalOfficeAdmins.officeId, officeId),
          eq(portalOfficeAdmins.userId, targetUser.id),
        ));

      if (existingAdmin) {
        return res.status(400).json({ error: "User is already an admin for this office" });
      }

      const [newAdmin] = await db.insert(portalOfficeAdmins).values({
        officeId,
        userId: targetUser.id,
        role: "admin",
      }).returning();

      res.status(201).json({ id: newAdmin.id, email: targetUser.email, role: newAdmin.role });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  router.delete("/:officeId/admins/:adminId", async (req, res) => {
    try {
      const userId = req.session.portalUserId!;
      const { officeId, adminId } = req.params;

      const [admin] = await db.select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.userId, userId)));

      if (!admin || admin.role !== "owner") {
        return res.status(403).json({ error: "Only the office owner can remove admins" });
      }

      const [targetAdmin] = await db.select()
        .from(portalOfficeAdmins)
        .where(eq(portalOfficeAdmins.id, adminId));

      if (!targetAdmin || targetAdmin.officeId !== officeId) {
        return res.status(404).json({ error: "Admin not found" });
      }

      if (targetAdmin.role === "owner") {
        return res.status(400).json({ error: "Cannot remove the office owner" });
      }

      await db.delete(portalOfficeAdmins).where(eq(portalOfficeAdmins.id, adminId));

      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  router.delete("/:officeId", async (req, res) => {
    try {
      const userId = req.session.portalUserId!;
      const { officeId } = req.params;

      const [admin] = await db.select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.userId, userId)));

      if (!admin || admin.role !== "owner") {
        return res.status(403).json({ error: "Only the office owner can remove an office" });
      }

      await db.delete(portalOffices).where(eq(portalOffices.id, officeId));

      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
