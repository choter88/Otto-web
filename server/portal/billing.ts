import { Router } from "express";
import Stripe from "stripe";
import { z } from "zod";
import { db } from "../db";
import { portalIdempotencyCache, portalOfficeAdmins, portalOffices, portalUsers, stripeWebhookEvents } from "@shared/schema";
import { and, eq, inArray, lt, isNull, isNotNull, sql } from "drizzle-orm";
import { portalAuthMiddleware } from "./auth";
import { retryStripeCall, stripeErrorResponse } from "./stripe-helpers";
import { sendSubscriptionConfirmationEmail, sendPaymentReceiptEmail, sendPaymentFailedEmail } from "./email";
import { checkRateLimit } from "../rate-limit";

const isProd = process.env.REPLIT_DEPLOYMENT === "1";
const GRACE_PERIOD_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function stripeEnv() {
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
    .select({
      subscriptionStatus: portalOffices.subscriptionStatus,
      pastDueAt: portalOffices.pastDueAt,
    })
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
    case "past_due": {
      // Grace period — check if expired
      const pastDueAt = office.pastDueAt;
      if (pastDueAt && Date.now() - pastDueAt.getTime() > GRACE_PERIOD_MS) {
        newStatus = "DISABLED";
      } else {
        newStatus = "GRACE";
      }
      break;
    }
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

/**
 * Disables offices whose grace period has expired.
 * Called by the daily cron job as a safety net for offices whose host isn't checking in.
 */
export async function enforceExpiredGracePeriods(): Promise<number> {
  const cutoff = new Date(Date.now() - GRACE_PERIOD_MS);
  const expired = await db
    .update(portalOffices)
    .set({ status: "DISABLED" })
    .where(
      and(
        eq(portalOffices.subscriptionStatus, "past_due"),
        isNotNull(portalOffices.pastDueAt),
        lt(portalOffices.pastDueAt, cutoff),
        sql`${portalOffices.status} != 'DISABLED'`
      )
    )
    .returning({ id: portalOffices.id });

  return expired.length;
}

/**
 * Disable offices whose trial has expired with no active subscription.
 * Called daily by the background jobs cron alongside grace period enforcement.
 */
export async function enforceExpiredTrials(): Promise<number> {
  const now = new Date();
  const expired = await db
    .update(portalOffices)
    .set({ status: "DISABLED" })
    .where(
      and(
        eq(portalOffices.subscriptionStatus, "trialing"),
        isNotNull(portalOffices.trialEndsAt),
        lt(portalOffices.trialEndsAt, now),
        sql`${portalOffices.status} != 'DISABLED'`,
      ),
    )
    .returning({ id: portalOffices.id });
  return expired.length;
}

/**
 * Prunes webhook events older than 30 days.
 */
export async function pruneOldWebhookEvents(): Promise<number> {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(stripeWebhookEvents)
    .where(lt(stripeWebhookEvents.processedAt, cutoff))
    .returning({ eventId: stripeWebhookEvents.eventId });

  return deleted.length;
}

/**
 * Prunes expired idempotency cache entries.
 */
export async function pruneExpiredIdempotencyCache(): Promise<number> {
  const deleted = await db
    .delete(portalIdempotencyCache)
    .where(lt(portalIdempotencyCache.expiresAt, new Date()))
    .returning({ key: portalIdempotencyCache.key });

  return deleted.length;
}

async function getFirstAdminOfficeId(userId: string): Promise<string | null> {
  const [admin] = await db
    .select({ officeId: portalOfficeAdmins.officeId })
    .from(portalOfficeAdmins)
    .where(and(eq(portalOfficeAdmins.userId, userId), inArray(portalOfficeAdmins.role, ["owner", "admin"])))
    .limit(1);
  return admin?.officeId ?? null;
}

/** Get the owner's user record for an office (for sending emails). */
async function getOfficeOwner(officeId: string): Promise<{ email: string; firstName: string | null } | null> {
  const [row] = await db
    .select({ email: portalUsers.email, firstName: portalUsers.firstName })
    .from(portalOfficeAdmins)
    .innerJoin(portalUsers, eq(portalOfficeAdmins.userId, portalUsers.id))
    .where(and(eq(portalOfficeAdmins.officeId, officeId), eq(portalOfficeAdmins.role, "owner")))
    .limit(1);
  return row ?? null;
}

export function createBillingRouter(): Router {
  const router = Router();

  // POST /portal/api/billing/create-checkout-session
  router.post("/create-checkout-session", portalAuthMiddleware, async (req: any, res) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      if (await checkRateLimit(ip, "billing/create-checkout", 5, 60)) {
        return res.status(429).json({ error: "Too many requests. Please try again in a minute." });
      }

      const { secretKey, priceId } = stripeEnv();
      if (!secretKey || !priceId) {
        return res.status(503).json({ error: "Payment processing is temporarily unavailable. Please try again later." });
      }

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

      // Prevent duplicate subscriptions — only allow checkout if no active subscription exists
      if (office.stripeSubscriptionId && ["active", "past_due"].includes(office.subscriptionStatus ?? "")) {
        return res.status(409).json({ error: "Office already has an active subscription. Use the billing portal to manage it." });
      }

      const stripe = getStripe();

      // Create or retrieve Stripe customer
      let customerId = office.stripeCustomerId;
      if (!customerId) {
        const customer = await retryStripeCall(() =>
          stripe.customers.create(
            { email: req.portalUser.email, metadata: { portalOfficeId: officeId } },
            { idempotencyKey: `create-customer-${officeId}` },
          ),
        );
        customerId = customer.id;
        await db
          .update(portalOffices)
          .set({ stripeCustomerId: customerId })
          .where(eq(portalOffices.id, officeId));
      }

      // Only offer trial if the office has never had a subscription before
      const hadPriorSubscription = !!office.stripeSubscriptionId;

      const origin = `${req.protocol}://${req.get("host")}`;
      const session = await retryStripeCall(() =>
        stripe.checkout.sessions.create(
          {
            customer: customerId!,
            mode: "subscription",
            line_items: [{ price: priceId, quantity: 1 }],
            ...(!hadPriorSubscription && {
              subscription_data: { trial_period_days: 14 },
            }),
            allow_promotion_codes: true,
            success_url: `${origin}/portal/billing?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${origin}/portal/billing`,
            client_reference_id: officeId,
          },
          { idempotencyKey: `checkout-${officeId}-${Math.floor(Date.now() / 60000)}` },
        ),
      );

      res.json({ url: session.url });
    } catch (error: any) {
      stripeErrorResponse(res, error);
    }
  });

  // POST /portal/api/billing/create-portal-session
  router.post("/create-portal-session", portalAuthMiddleware, async (req: any, res) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      if (await checkRateLimit(ip, "billing/create-portal", 5, 60)) {
        return res.status(429).json({ error: "Too many requests. Please try again in a minute." });
      }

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
      const session = await retryStripeCall(() =>
        stripe.billingPortal.sessions.create({
          customer: office.stripeCustomerId!,
          return_url: `${origin}/portal/billing`,
        }),
      );

      res.json({ url: session.url });
    } catch (error: any) {
      stripeErrorResponse(res, error);
    }
  });

  return router;
}

// Stripe webhook handler — mounted separately without portal auth or session middleware
export function createStripeWebhookRouter(): Router {
  const router = Router();

  router.post("/stripe", async (req, res) => {
    const { webhookSecret } = stripeEnv();
    if (!webhookSecret) return res.status(503).send("Webhook not configured");

    const sig = req.headers["stripe-signature"];
    if (!sig) return res.status(400).send("Missing stripe-signature header");

    // express.json() already parsed the body, but saved the raw buffer in req.rawBody
    // via its verify callback. Stripe requires the raw bytes for signature verification.
    const rawBody = (req as any).rawBody as Buffer | undefined;
    if (!rawBody) return res.status(400).send("Raw body unavailable");

    let event: Stripe.Event;
    try {
      const stripe = getStripe();
      event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
    } catch (err: any) {
      return res.status(400).send(`Webhook signature verification failed: ${err.message}`);
    }

    // Webhook idempotency: skip already-processed events
    const [existing] = await db
      .select({ eventId: stripeWebhookEvents.eventId })
      .from(stripeWebhookEvents)
      .where(eq(stripeWebhookEvents.eventId, event.id))
      .limit(1);

    if (existing) {
      return res.json({ received: true });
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

          const subscription = await retryStripeCall(() =>
            stripe.subscriptions.retrieve(subscriptionId!),
          );
          const trialEnd = subscription.trial_end ? new Date(subscription.trial_end * 1000) : null;

          const [office] = await db
            .update(portalOffices)
            .set({
              stripeCustomerId: typeof session.customer === "string" ? session.customer : session.customer?.id ?? null,
              stripeSubscriptionId: subscriptionId,
              subscriptionStatus: subscription.status,
              trialEndsAt: trialEnd,
              currentPeriodEnd: getSubscriptionPeriodEnd(subscription),
            })
            .where(eq(portalOffices.id, officeId))
            .returning({ name: portalOffices.name });

          await syncLicenseStatusFromSubscription(officeId);

          // Send subscription confirmation email — fire-and-forget
          const owner = await getOfficeOwner(officeId);
          if (owner) {
            sendSubscriptionConfirmationEmail(
              owner.email,
              office?.name ?? "your practice",
              session.amount_total,
              trialEnd,
              owner.firstName,
            ).catch(() => {});
          }
          break;
        }

        case "customer.subscription.updated": {
          const subscription = event.data.object as Stripe.Subscription;
          const [office] = await db
            .select({ id: portalOffices.id, pastDueAt: portalOffices.pastDueAt })
            .from(portalOffices)
            .where(eq(portalOffices.stripeSubscriptionId, subscription.id))
            .limit(1);

          if (office) {
            const updates: Record<string, any> = {
              subscriptionStatus: subscription.status,
              currentPeriodEnd: getSubscriptionPeriodEnd(subscription),
              trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
            };

            if (subscription.status === "past_due" && !office.pastDueAt) {
              updates.pastDueAt = new Date();
            } else if (subscription.status !== "past_due") {
              updates.pastDueAt = null;
            }

            await db
              .update(portalOffices)
              .set(updates)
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

          const [officeRow] = await db
            .select({ id: portalOffices.id, name: portalOffices.name })
            .from(portalOffices)
            .where(eq(portalOffices.stripeSubscriptionId, subscriptionId))
            .limit(1);

          if (officeRow) {
            const stripe = getStripe();
            const subscription = await retryStripeCall(() =>
              stripe.subscriptions.retrieve(subscriptionId!),
            );
            const periodEnd = getSubscriptionPeriodEnd(subscription);
            await db
              .update(portalOffices)
              .set({
                subscriptionStatus: "active",
                currentPeriodEnd: periodEnd,
                pastDueAt: null, // Payment recovered — clear grace period
              })
              .where(eq(portalOffices.id, officeRow.id));

            await syncLicenseStatusFromSubscription(officeRow.id);

            // Send receipt only for renewals (not the first payment which checkout.session.completed covers)
            if (invoice.billing_reason === "subscription_cycle" && invoice.amount_paid > 0) {
              const owner = await getOfficeOwner(officeRow.id);
              if (owner) {
                sendPaymentReceiptEmail(
                  owner.email,
                  officeRow.name,
                  invoice.amount_paid,
                  periodEnd,
                  owner.firstName,
                ).catch(() => {});
              }
            }
          }
          break;
        }

        case "invoice.payment_failed": {
          const invoice = event.data.object as Stripe.Invoice;
          const subscriptionId = getInvoiceSubscriptionId(invoice);
          if (!subscriptionId) break;

          const [office] = await db
            .select({ id: portalOffices.id, pastDueAt: portalOffices.pastDueAt })
            .from(portalOffices)
            .where(eq(portalOffices.stripeSubscriptionId, subscriptionId))
            .limit(1);

          if (office) {
            const updates: Record<string, any> = { subscriptionStatus: "past_due" };
            // Only set pastDueAt on first failure — preserve the original timestamp
            if (!office.pastDueAt) {
              updates.pastDueAt = new Date();
            }
            await db
              .update(portalOffices)
              .set(updates)
              .where(eq(portalOffices.id, office.id));

            await syncLicenseStatusFromSubscription(office.id);

            // Notify the office owner that payment failed
            try {
              const owner = await getOfficeOwner(office.id);
              if (owner) {
                const [officeData] = await db
                  .select({ name: portalOffices.name })
                  .from(portalOffices)
                  .where(eq(portalOffices.id, office.id))
                  .limit(1);
                sendPaymentFailedEmail(owner.email, officeData?.name || "your practice", owner.firstName).catch(() => {});
              }
            } catch { /* fire-and-forget */ }
          }
          break;
        }
      }

      // Record event as processed for idempotency
      try {
        await db.insert(stripeWebhookEvents).values({
          eventId: event.id,
          eventType: event.type,
        });
      } catch {
        // Ignore unique constraint violation from concurrent duplicate delivery
      }

      res.json({ received: true });
    } catch (error: any) {
      console.error("Stripe webhook processing error:", error);
      res.status(500).json({ error: "Webhook processing failed" });
    }
  });

  return router;
}
