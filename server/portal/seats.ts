import { Router } from "express";
import Stripe from "stripe";
import { z } from "zod";
import { db } from "../db";
import { portalOfficeAdmins, portalOffices } from "@shared/schema";
import { and, eq, inArray } from "drizzle-orm";
import { portalAuthMiddleware } from "./auth";
import { retryStripeCall, stripeErrorResponse } from "./stripe-helpers";
import { calculateMonthlyPrice, getAdditionalClientCount, seatPriceImpact, MAX_SEATS_PER_TYPE } from "./pricing";

function stripeEnv() {
  const liveKey = (process.env.STRIPE_SECRET_KEY_LIVE || "").trim();
  const isLive = liveKey.startsWith("sk_live_") || liveKey.startsWith("rk_live_");
  const secretKey = isLive ? liveKey : (process.env.STRIPE_SECRET_KEY_TEST || "").trim();
  const clientSeatPriceId = isLive
    ? (process.env.STRIPE_CLIENT_SEAT_PRICE_ID_LIVE || "").trim()
    : (process.env.STRIPE_CLIENT_SEAT_PRICE_ID_TEST || "").trim();
  const tabletSeatPriceId = isLive
    ? (process.env.STRIPE_TABLET_SEAT_PRICE_ID_LIVE || "").trim()
    : (process.env.STRIPE_TABLET_SEAT_PRICE_ID_TEST || "").trim();
  return {
    secretKey: secretKey || undefined,
    clientSeatPriceId: clientSeatPriceId || undefined,
    tabletSeatPriceId: tabletSeatPriceId || undefined,
  };
}

function getStripe(): Stripe {
  const { secretKey } = stripeEnv();
  if (!secretKey) throw new Error("Stripe is not configured");
  return new Stripe(secretKey);
}

const seatSchema = z.object({
  type: z.enum(["client", "tablet"]),
  quantity: z.number().int().min(1).max(50).default(1),
});

async function verifyOfficeAdmin(userId: string, officeId: string) {
  const [admin] = await db
    .select({ role: portalOfficeAdmins.role })
    .from(portalOfficeAdmins)
    .where(and(eq(portalOfficeAdmins.userId, userId), eq(portalOfficeAdmins.officeId, officeId)))
    .limit(1);
  if (!admin || !["owner", "admin"].includes(admin.role)) return null;
  return admin;
}

/**
 * Update the Stripe subscription to reflect new seat quantities.
 * Creates new line items if they don't exist yet, or updates quantities.
 */
async function updateStripeSubscriptionSeats(
  subscriptionId: string,
  clientSlots: number,
  tabletSlots: number,
): Promise<void> {
  const stripe = getStripe();
  const { clientSeatPriceId, tabletSeatPriceId } = stripeEnv();

  const subscription = await retryStripeCall(() =>
    stripe.subscriptions.retrieve(subscriptionId),
  ) as Stripe.Subscription;

  const items = subscription.items?.data ?? [];
  const updates: Stripe.SubscriptionUpdateParams.Item[] = [];

  // Handle additional client seats
  const additionalClients = getAdditionalClientCount(clientSlots);
  if (clientSeatPriceId) {
    const existingClientItem = items.find((item: Stripe.SubscriptionItem) => {
      const priceId = typeof item.price === "string" ? item.price : item.price?.id;
      return priceId === clientSeatPriceId;
    });

    if (existingClientItem) {
      if (additionalClients > 0) {
        updates.push({ id: existingClientItem.id, quantity: additionalClients });
      } else {
        updates.push({ id: existingClientItem.id, deleted: true });
      }
    } else if (additionalClients > 0) {
      updates.push({ price: clientSeatPriceId, quantity: additionalClients });
    }
  }

  // Handle tablet seats
  if (tabletSeatPriceId) {
    const existingTabletItem = items.find((item: Stripe.SubscriptionItem) => {
      const priceId = typeof item.price === "string" ? item.price : item.price?.id;
      return priceId === tabletSeatPriceId;
    });

    if (existingTabletItem) {
      if (tabletSlots > 0) {
        updates.push({ id: existingTabletItem.id, quantity: tabletSlots });
      } else {
        updates.push({ id: existingTabletItem.id, deleted: true });
      }
    } else if (tabletSlots > 0) {
      updates.push({ price: tabletSeatPriceId, quantity: tabletSlots });
    }
  }

  if (updates.length > 0) {
    await retryStripeCall(() =>
      stripe.subscriptions.update(subscriptionId, {
        items: updates,
        proration_behavior: "create_prorations",
      }),
    );
  }
}

export function createSeatsRouter(): Router {
  const router = Router();

  router.use(portalAuthMiddleware);

  // POST /portal/api/offices/:officeId/seats/add
  router.post("/:officeId/seats/add", async (req: any, res) => {
    try {
      const userId = req.session.portalUserId as string;
      const { officeId } = req.params;

      const admin = await verifyOfficeAdmin(userId, officeId);
      if (!admin) return res.status(403).json({ error: "Not authorized" });

      const data = seatSchema.parse(req.body);

      const [office] = await db
        .select()
        .from(portalOffices)
        .where(eq(portalOffices.id, officeId))
        .limit(1);
      if (!office) return res.status(404).json({ error: "Office not found" });

      const newClientSlots = data.type === "client"
        ? office.clientSlots + data.quantity
        : office.clientSlots;
      const newTabletSlots = data.type === "tablet"
        ? office.tabletSlots + data.quantity
        : office.tabletSlots;

      // Enforce seat cap to protect against accidental over-charge
      if (newClientSlots > MAX_SEATS_PER_TYPE) {
        return res.status(400).json({
          error: `Client workstations are capped at ${MAX_SEATS_PER_TYPE} per office to protect against accidental charges. Contact support if you need more.`,
        });
      }
      if (newTabletSlots > MAX_SEATS_PER_TYPE) {
        return res.status(400).json({
          error: `Tablets are capped at ${MAX_SEATS_PER_TYPE} per office to protect against accidental charges. Contact support if you need more.`,
        });
      }

      const newPrice = calculateMonthlyPrice(newClientSlots, newTabletSlots, office.pricingPhase);

      // Update database
      const [updated] = await db
        .update(portalOffices)
        .set({
          clientSlots: newClientSlots,
          tabletSlots: newTabletSlots,
          monthlyPriceCents: newPrice,
        })
        .where(eq(portalOffices.id, officeId))
        .returning();

      // Update Stripe subscription if it exists
      if (office.stripeSubscriptionId && ["active", "trialing"].includes(office.subscriptionStatus ?? "")) {
        try {
          await updateStripeSubscriptionSeats(office.stripeSubscriptionId, newClientSlots, newTabletSlots);
        } catch (error: any) {
          console.error("Failed to update Stripe subscription seats:", error.message);
          // Don't fail the request — the database is updated, webhook will eventually sync
        }
      }

      res.json({
        clientSlots: updated.clientSlots,
        tabletSlots: updated.tabletSlots,
        monthlyPriceCents: updated.monthlyPriceCents,
        priceImpact: seatPriceImpact(office.pricingPhase) * data.quantity,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      stripeErrorResponse(res, error);
    }
  });

  // POST /portal/api/offices/:officeId/seats/remove
  router.post("/:officeId/seats/remove", async (req: any, res) => {
    try {
      const userId = req.session.portalUserId as string;
      const { officeId } = req.params;

      const admin = await verifyOfficeAdmin(userId, officeId);
      if (!admin) return res.status(403).json({ error: "Not authorized" });

      const data = seatSchema.parse(req.body);

      const [office] = await db
        .select()
        .from(portalOffices)
        .where(eq(portalOffices.id, officeId))
        .limit(1);
      if (!office) return res.status(404).json({ error: "Office not found" });

      let newClientSlots = office.clientSlots;
      let newTabletSlots = office.tabletSlots;

      if (data.type === "client") {
        newClientSlots = Math.max(1, office.clientSlots - data.quantity);
        if (newClientSlots === office.clientSlots) {
          return res.status(400).json({ error: "Cannot remove workstations below the minimum of 1." });
        }
      } else {
        newTabletSlots = Math.max(0, office.tabletSlots - data.quantity);
        if (newTabletSlots === office.tabletSlots) {
          return res.status(400).json({ error: "No tablet seats to remove." });
        }
      }

      const newPrice = calculateMonthlyPrice(newClientSlots, newTabletSlots, office.pricingPhase);

      // Update database
      const [updated] = await db
        .update(portalOffices)
        .set({
          clientSlots: newClientSlots,
          tabletSlots: newTabletSlots,
          monthlyPriceCents: newPrice,
        })
        .where(eq(portalOffices.id, officeId))
        .returning();

      // Update Stripe subscription if it exists
      if (office.stripeSubscriptionId && ["active", "trialing"].includes(office.subscriptionStatus ?? "")) {
        try {
          await updateStripeSubscriptionSeats(office.stripeSubscriptionId, newClientSlots, newTabletSlots);
        } catch (error: any) {
          console.error("Failed to update Stripe subscription seats:", error.message);
        }
      }

      const response: Record<string, any> = {
        clientSlots: updated.clientSlots,
        tabletSlots: updated.tabletSlots,
        monthlyPriceCents: updated.monthlyPriceCents,
        priceImpact: -(seatPriceImpact(office.pricingPhase) * data.quantity),
      };

      // Note: we don't disconnect active sessions when seats are removed.
      // Limits are enforced on the next connection attempt.

      res.json(response);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      stripeErrorResponse(res, error);
    }
  });

  return router;
}
