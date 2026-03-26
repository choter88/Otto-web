import { Router } from "express";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import { db } from "../db";
import { portalInviteCodes, portalOfficeAdmins, portalOffices } from "@shared/schema";
import { and, eq } from "drizzle-orm";
import { portalAuthMiddleware } from "./auth";
import { checkRateLimit } from "../rate-limit";

// 32-char alphabet excludes ambiguous characters (I, O, 0, 1) (F-08)
const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateInviteCode(): string {
  // 6-char alphanumeric code: 32^6 ≈ 1B possibilities (~30 bits entropy)
  const bytes = randomBytes(6);
  return Array.from(bytes).map(b => INVITE_CODE_ALPHABET[b % 32]).join("");
}

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export function createInviteCodesRouter(): Router {
  const router = Router();

  // POST /portal/api/offices/:officeId/invite-codes
  router.post("/:officeId/invite-codes", portalAuthMiddleware, async (req: any, res) => {
    try {
      const officeId = z.string().uuid().parse(req.params.officeId);
      const userId = req.session.portalUserId as string;

      // Verify user is admin/owner
      const [admin] = await db
        .select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.userId, userId), eq(portalOfficeAdmins.officeId, officeId)))
        .limit(1);

      if (!admin || !["owner", "admin"].includes(admin.role)) {
        return res.status(403).json({ error: "Not authorized" });
      }

      // Auto-revoke any previously active invite codes for this office
      await db
        .update(portalInviteCodes)
        .set({ status: "revoked", revokedAt: new Date() })
        .where(and(eq(portalInviteCodes.officeId, officeId), eq(portalInviteCodes.status, "active")));

      const code = generateInviteCode();
      const codeHash = hashCode(code);
      const codeLast4 = code.slice(-4);
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

      await db.insert(portalInviteCodes).values({
        officeId,
        codeHash,
        codeLast4,
        createdBy: userId,
        expiresAt,
        maxUses: 999,
      });

      res.status(201).json({
        code,
        expiresAt: expiresAt.toISOString(),
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}

export function createInviteCodeValidationRouter(): Router {
  const router = Router();

  // POST /portal/api/invite-codes/validate (public, rate limited)
  router.post("/validate", async (req, res) => {
    try {
      const ip = req.ip || req.socket?.remoteAddress || "unknown";
      if (await checkRateLimit(ip, "invite-code-validate", 20, 60)) {
        return res.status(429).json({ error: "Too many attempts. Please wait and retry." });
      }

      const schema = z.object({
        inviteCode: z.string().min(1, "Invite code is required"),
        installationId: z.string().min(1, "Installation ID is required"),
      });
      const data = schema.parse(req.body);

      const codeHash = hashCode(data.inviteCode.trim());

      const [invite] = await db
        .select()
        .from(portalInviteCodes)
        .where(eq(portalInviteCodes.codeHash, codeHash))
        .limit(1);

      if (!invite) {
        return res.json({ valid: false, officeName: null, officeId: null });
      }

      // Check not expired, not revoked, under max uses
      if (invite.status !== "active") {
        return res.json({ valid: false, officeName: null, officeId: null });
      }

      if (invite.expiresAt.getTime() < Date.now()) {
        return res.json({ valid: false, officeName: null, officeId: null });
      }

      if (invite.usedCount >= invite.maxUses) {
        return res.json({ valid: false, officeName: null, officeId: null });
      }

      // Check office is active or trialing
      const [office] = await db
        .select({
          id: portalOffices.id,
          name: portalOffices.name,
          status: portalOffices.status,
          subscriptionStatus: portalOffices.subscriptionStatus,
        })
        .from(portalOffices)
        .where(eq(portalOffices.id, invite.officeId))
        .limit(1);

      if (!office) {
        return res.json({ valid: false, officeName: null, officeId: null });
      }

      const isActive = office.status === "ACTIVE";
      const isTrialing = office.subscriptionStatus === "trialing";
      if (!isActive && !isTrialing) {
        return res.json({ valid: false, officeName: null, officeId: null });
      }

      res.json({
        valid: true,
        officeName: office.name,
        officeId: office.id,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
