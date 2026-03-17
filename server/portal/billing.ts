import { Router, raw } from "express";
import Stripe from "stripe";
import { z } from "zod";
import { db } from "../db";
import { portalOfficeAdmins, portalOffices } from "@shared/schema";
import { and, eq, inArray } from "drizzle-orm";
import { portalAuthMiddleware } from "./auth";

const isProd = process.env.REPLIT_DEPLOYMENT === "1";

function stripeEnv() {
  const secretKey = isProd
    ? process.env.STRIPE_SECRET_KEY_LIVE
    : process.env.STRIPE_SECRET_KEY_TEST;
  const priceId = isProd
    ? process.env.STRIPE_PRICE_ID_LIVE
    : process.env.STRIPE_PRICE_ID_TEST;
  const webhookSecret = isProd
    ? process.env.STRIPE_WEBHOOK_SECRET_LIVE
    : process.env.STRIPE_WEBHOOK_SECRET_TEST;
  return { secretKey, priceId, webhookSecret };
}

function getStripe(): Stripe {
  const { secretKey } = stripeEnv();
  if (!secretKey) {
    const label = isProd ? "STRIPE_SECRET_KEY_LIVE" : "STRIPE_SECRET_KEY_TEST";
    throw new Error(`${label} is not configured`);
  }
  return new Stripe(secretKey);
}

/** In Stripe v20, current_period_end moved from Subscription to SubscriptionItem */
function getSubscriptionPeriodEnd(subscription: Stripe.Subscription): Date | null {
  const item = subscription.items?.data?.[0];
  if (item?.current_period_end) {
    return new Date(item.current_period_end * 1000);
  }
  return null;
}

/** In Stripe v20, invoice.subscription moved to invoice.parent.subscription_details */
function getInvoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const subDetails = invoice.parent?.subscription_details;
  if (!subDetails) return null;
  return typeof subDetails.subscription === "string"
    ? subDetails.subscription
    : subDetails.subscription?.id ?? null;
}

/**
 * Maps Stripe subscription status to portal_offices.status (license status).
 * This is the ONLY place that automatically changes office status based on payment.
 */
export async function syncLicenseStatusFromSubscription(officeId: string): Promise<void> {
  const [office] = await db
    .select({ subscriptionStatus: portalOffices.subscriptionStatus })
    .from(portalOffices)
    .where(eq(portalOffices.id, officeId))
    .limit(1);

  if (!office) return;

  const sub = office.subscriptionStatus ?? "trialing";
  let newStatus: string;

  switch (sub) {
    case "trialing":
    case "active":
      newStatus = "ACTIVE";
      break;
    case "past_due":
      // Grace period — keep active, do not immediately disable
      newStatus = "ACTIVE";
      break;
    case "canceled":
    case "unpaid":
    default:
      newStatus = "DISABLED";
      break;
  }

  await db
    .update(portalOffices)
    .set({ status: newStatus })
    .where(eq(portalOffices.id, officeId));
}

async function getFirstAdminOfficeId(userId: string): Promise<string | null> {
  const [admin] = await db
    .select({ officeId: portalOfficeAdmins.officeId })
    .from(portalOfficeAdmins)
    .where(and(eq(portalOfficeAdmins.userId, userId), inArray(portalOfficeAdmins.role, ["owner", "admin"])))
    .limit(1);
  return admin?.officeId ?? null;
}

export function createBillingRouter(): Router {
  const router = Router();

  // POST /portal/api/billing/create-checkout-session
  router.post("/create-checkout-session", portalAuthMiddleware, async (req: any, res) => {
    try {
      const { priceId } = stripeEnv();
      if (!priceId) return res.status(503).json({ error: "Billing is not configured" });

      const userId = req.session.portalUserId as string;
      const officeId = req.body.officeId || (await getFirstAdminOfficeId(userId));
      if (!officeId) return res.status(400).json({ error: "No office found" });

      // Verify user is admin/owner
      const [admin] = await db
        .select()
        .from(portalOfficeAdmins)
        .where(and(eq(portalOfficeAdmins.userId, userId), eq(portalOfficeAdmins.officeId, officeId)))
        .limit(1);
      if (!admin || !["owner", "admin"].includes(admin.role)) {
        return res.status(403).json({ error: "Not authorized" });
      }

      const [office] = await db
        .select()
        .from(portalOffices)
        .where(eq(portalOffices.id, officeId))
        .limit(1);
      if (!office) return res.status(404).json({ error: "Office not found" });

      const stripe = getStripe();

      // Create or retrieve Stripe customer
      let customerId = office.stripeCustomerId;
      if (!customerId) {
        const customer = await stripe.customers.create({
          email: req.portalUser.email,
          metadata: { portalOfficeId: officeId },
        });
        customerId = customer.id;
        await db
          .update(portalOffices)
          .set({ stripeCustomerId: customerId })
          .where(eq(portalOffices.id, officeId));
      }

      const origin = `${req.protocol}://${req.get("host")}`;
      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        mode: "subscription",
        line_items: [{ price: priceId, quantity: 1 }],
        subscription_data: {
          trial_period_days: 14,
        },
        success_url: `${origin}/portal/billing?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/portal/billing`,
        client_reference_id: officeId,
      });

      res.json({ url: session.url });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // POST /portal/api/billing/create-portal-session
  router.post("/create-portal-session", portalAuthMiddleware, async (req: any, res) => {
    try {
      const userId = req.session.portalUserId as string;
      const officeId = req.body.officeId || (await getFirstAdminOfficeId(userId));
      if (!officeId) return res.status(400).json({ error: "No office found" });

      const [office] = await db
        .select({ stripeCustomerId: portalOffices.stripeCustomerId })
        .from(portalOffices)
        .where(eq(portalOffices.id, officeId))
        .limit(1);

      if (!office?.stripeCustomerId) {
        return res.status(400).json({ error: "No billing account found. Start a subscription first." });
      }

      const stripe = getStripe();
      const origin = `${req.protocol}://${req.get("host")}`;
      const session = await stripe.billingPortal.sessions.create({
        customer: office.stripeCustomerId,
        return_url: `${origin}/portal/billing`,
      });

      res.json({ url: session.url });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}

// Stripe webhook handler — mounted separately without portal auth or session middleware
export function createStripeWebhookRouter(): Router {
  const router = Router();

  router.post("/stripe", raw({ type: "application/json" }), async (req, res) => {
    const { webhookSecret } = stripeEnv();
    if (!webhookSecret) return res.status(503).send("Webhook not configured");

    const sig = req.headers["stripe-signature"];
    if (!sig) return res.status(400).send("Missing stripe-signature header");

    let event: Stripe.Event;
    try {
      const stripe = getStripe();
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err: any) {
      return res.status(400).send(`Webhook signature verification failed: ${err.message}`);
    }

    try {
      switch (event.type) {
        case "checkout.session.completed": {
          const session = event.data.object as Stripe.Checkout.Session;
          const officeId = session.client_reference_id;
          if (!officeId) break;

          const stripe = getStripe();
          const subscriptionId =
            typeof session.subscription === "string"
              ? session.subscription
              : session.subscription?.id;

          if (!subscriptionId) break;

          const subscription = await stripe.subscriptions.retrieve(subscriptionId);

          await db
            .update(portalOffices)
            .set({
              stripeCustomerId: typeof session.customer === "string" ? session.customer : session.customer?.id ?? null,
              stripeSubscriptionId: subscriptionId,
              subscriptionStatus: subscription.status,
              trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
              currentPeriodEnd: getSubscriptionPeriodEnd(subscription),
            })
            .where(eq(portalOffices.id, officeId));

          await syncLicenseStatusFromSubscription(officeId);
          break;
        }

        case "customer.subscription.updated": {
          const subscription = event.data.object as Stripe.Subscription;
          const [office] = await db
            .select({ id: portalOffices.id })
            .from(portalOffices)
            .where(eq(portalOffices.stripeSubscriptionId, subscription.id))
            .limit(1);

          if (office) {
            await db
              .update(portalOffices)
              .set({
                subscriptionStatus: subscription.status,
                currentPeriodEnd: getSubscriptionPeriodEnd(subscription),
                trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
              })
              .where(eq(portalOffices.id, office.id));

            await syncLicenseStatusFromSubscription(office.id);
          }
          break;
        }

        case "customer.subscription.deleted": {
          const subscription = event.data.object as Stripe.Subscription;
          const [office] = await db
            .select({ id: portalOffices.id })
            .from(portalOffices)
            .where(eq(portalOffices.stripeSubscriptionId, subscription.id))
            .limit(1);

          if (office) {
            await db
              .update(portalOffices)
              .set({ subscriptionStatus: "canceled" })
              .where(eq(portalOffices.id, office.id));

            await syncLicenseStatusFromSubscription(office.id);
          }
          break;
        }

        case "invoice.payment_succeeded": {
          const invoice = event.data.object as Stripe.Invoice;
          const subscriptionId = getInvoiceSubscriptionId(invoice);
          if (!subscriptionId) break;

          const [office] = await db
            .select({ id: portalOffices.id })
            .from(portalOffices)
            .where(eq(portalOffices.stripeSubscriptionId, subscriptionId))
            .limit(1);

          if (office) {
            const stripe = getStripe();
            const subscription = await stripe.subscriptions.retrieve(subscriptionId);
            await db
              .update(portalOffices)
              .set({
                subscriptionStatus: "active",
                currentPeriodEnd: getSubscriptionPeriodEnd(subscription),
              })
              .where(eq(portalOffices.id, office.id));

            await syncLicenseStatusFromSubscription(office.id);
          }
          break;
        }

        case "invoice.payment_failed": {
          const invoice = event.data.object as Stripe.Invoice;
          const subscriptionId = getInvoiceSubscriptionId(invoice);
          if (!subscriptionId) break;

          const [office] = await db
            .select({ id: portalOffices.id })
            .from(portalOffices)
            .where(eq(portalOffices.stripeSubscriptionId, subscriptionId))
            .limit(1);

          if (office) {
            await db
              .update(portalOffices)
              .set({ subscriptionStatus: "past_due" })
              .where(eq(portalOffices.id, office.id));

            await syncLicenseStatusFromSubscription(office.id);
          }
          break;
        }
      }

      res.json({ received: true });
    } catch (error: any) {
      console.error("Stripe webhook processing error:", error);
      res.status(500).json({ error: "Webhook processing failed" });
    }
  });

  return router;
}
