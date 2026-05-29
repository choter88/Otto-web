import { Router } from "express";
import Stripe from "stripe";
import { z } from "zod";
import { db } from "../db";
import { portalIdempotencyCache, portalOfficeAdmins, portalOffices, portalUsers, stripeWebhookEvents } from "@shared/schema";
import { and, eq, inArray, lt, isNull, isNotNull, sql } from "drizzle-orm";
import { portalAuthMiddleware } from "./auth";
import { retryStripeCall, stripeErrorResponse } from "./stripe-helpers";
import { sendSubscriptionConfirmationEmail, sendPaymentReceiptEmail, sendPaymentFailedEmail, sendCancellationEmail } from "./email";
import { checkRateLimit } from "../rate-limit";
import { calculateMonthlyPrice, getAdditionalClientCount } from "./pricing";

const GRACE_PERIOD_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function stripeEnv() {
  // Use live keys if the live secret key starts with sk_live, otherwise test.
  const liveKey = (process.env.STRIPE_SECRET_KEY_LIVE || "").trim();
  const isLive = liveKey.startsWith("sk_live_") || liveKey.startsWith("rk_live_");
  const secretKey = isLive ? liveKey : (process.env.STRIPE_SECRET_KEY_TEST || "").trim();

  const publishableKey = isLive
    ? (process.env.STRIPE_PUBLISHABLE_KEY_LIVE || "").trim()
    : (process.env.STRIPE_PUBLISHABLE_KEY_TEST || "").trim();

  const basePriceId = isLive
    ? (process.env.STRIPE_BASE_PRICE_ID_LIVE || "").trim()
    : (process.env.STRIPE_BASE_PRICE_ID_TEST || "").trim();
  const clientSeatPriceId = isLive
    ? (process.env.STRIPE_CLIENT_SEAT_PRICE_ID_LIVE || "").trim()
    : (process.env.STRIPE_CLIENT_SEAT_PRICE_ID_TEST || "").trim();
  const tabletSeatPriceId = isLive
    ? (process.env.STRIPE_TABLET_SEAT_PRICE_ID_LIVE || "").trim()
    : (process.env.STRIPE_TABLET_SEAT_PRICE_ID_TEST || "").trim();

  const webhookSecret = isLive
    ? (process.env.STRIPE_WEBHOOK_SECRET_LIVE || "").trim()
    : (process.env.STRIPE_WEBHOOK_SECRET_TEST || "").trim();

  return {
    secretKey: secretKey || undefined,
    publishableKey: publishableKey || undefined,
    basePriceId: basePriceId || undefined,
    clientSeatPriceId: clientSeatPriceId || undefined,
    tabletSeatPriceId: tabletSeatPriceId || undefined,
    webhookSecret: webhookSecret || undefined,
  };
}

export function getStripe(): Stripe {
  const { secretKey } = stripeEnv();
  if (!secretKey) {
    const label = process.env.STRIPE_SECRET_KEY_LIVE ? "STRIPE_SECRET_KEY_LIVE" : "STRIPE_SECRET_KEY_TEST";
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
 * Also handles trial-only offices (no subscription yet).
 * This is the ONLY place that automatically changes office status based on payment.
 */
export async function syncLicenseStatusFromSubscription(officeId: string): Promise<void> {
  const [office] = await db
    .select({
      subscriptionStatus: portalOffices.subscriptionStatus,
      pastDueAt: portalOffices.pastDueAt,
      trialEndsAt: portalOffices.trialEndsAt,
      stripeSubscriptionId: portalOffices.stripeSubscriptionId,
    })
    .from(portalOffices)
    .where(eq(portalOffices.id, officeId))
    .limit(1);

  if (!office) return;

  const SOFT_GRACE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days after trial
  const now = Date.now();
  let newStatus: string;

  // If office has an active Stripe subscription, use subscription status
  if (office.stripeSubscriptionId) {
    const sub = office.subscriptionStatus ?? "trialing";

    switch (sub) {
      case "trialing":
      case "active":
        newStatus = "ACTIVE";
        break;
      case "past_due": {
        const pastDueAt = office.pastDueAt;
        if (pastDueAt && now - pastDueAt.getTime() > GRACE_PERIOD_MS) {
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
  } else {
    // No subscription — check trial period
    const trialEndsAt = office.trialEndsAt;
    if (!trialEndsAt) {
      // No trial set yet (office not activated) — keep current status
      return;
    }

    const trialEnd = trialEndsAt.getTime();
    if (now <= trialEnd) {
      // Within trial
      newStatus = "ACTIVE";
    } else if (now <= trialEnd + SOFT_GRACE_MS) {
      // Within 3-day soft grace after trial
      newStatus = "ACTIVE";
    } else {
      // Trial + soft grace expired
      newStatus = "DISABLED";
    }
  }

  await db
    .update(portalOffices)
    .set({ status: newStatus })
    .where(eq(portalOffices.id, officeId));
}

/**
 * Disables offices whose grace period has expired.
 * Called by the daily cron job as a safety net for offices whose host isn't checking in.
 * Returns the IDs of disabled offices so callers can send notification emails.
 */
export async function enforceExpiredGracePeriods(): Promise<string[]> {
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

  return expired.map((r) => r.id);
}

/**
 * Disables offices whose free trial + 3-day soft grace has expired and have no subscription.
 * Called by the daily cron job as a safety net for offices whose host isn't checking in.
 * Returns the IDs of disabled offices so callers can send notification emails.
 */
export async function enforceExpiredTrials(): Promise<string[]> {
  const SOFT_GRACE_MS = 3 * 24 * 60 * 60 * 1000;
  // Trial + soft grace = total 10 days from activation
  const cutoff = new Date(Date.now() - SOFT_GRACE_MS);
  const expired = await db
    .update(portalOffices)
    .set({ status: "DISABLED" })
    .where(
      and(
        isNull(portalOffices.stripeSubscriptionId),
        isNotNull(portalOffices.trialEndsAt),
        lt(portalOffices.trialEndsAt, cutoff),
        sql`${portalOffices.status} != 'DISABLED'`
      )
    )
    .returning({ id: portalOffices.id });

  return expired.map((r) => r.id);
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

/**
 * Sync slot counts from Stripe subscription item quantities back to the office record.
 */
async function syncSlotsFromSubscription(officeId: string, subscription: Stripe.Subscription): Promise<void> {
  const { basePriceId, clientSeatPriceId, tabletSeatPriceId } = stripeEnv();
  const items = subscription.items?.data ?? [];

  let clientSlots = 1; // base includes 1
  let tabletSlots = 0;

  for (const item of items) {
    const priceId = typeof item.price === "string" ? item.price : item.price?.id;
    if (priceId === clientSeatPriceId) {
      // Additional client seats — add to the 1 included in base
      clientSlots = 1 + (item.quantity ?? 0);
    } else if (priceId === tabletSeatPriceId) {
      tabletSlots = item.quantity ?? 0;
    }
  }

  await db
    .update(portalOffices)
    .set({
      clientSlots,
      tabletSlots,
      monthlyPriceCents: calculateMonthlyPrice(clientSlots, tabletSlots),
    })
    .where(eq(portalOffices.id, officeId));
}

export function createBillingRouter(): Router {
  const router = Router();

  // GET /portal/api/billing/config
  // Returns the Stripe publishable key so the client can initialize Stripe.js
  // for embedded checkout. Publishable keys are safe to expose in the browser.
  router.get("/config", (_req, res) => {
    const { publishableKey } = stripeEnv();
    if (!publishableKey) {
      return res.status(503).json({ error: "Billing is not configured" });
    }
    res.json({ publishableKey });
  });

  // POST /portal/api/billing/create-checkout-session
  router.post("/create-checkout-session", portalAuthMiddleware, async (req: any, res) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      if (await checkRateLimit(ip, "billing/create-checkout", 5, 60)) {
        return res.status(429).json({ error: "Too many requests. Please try again in a minute." });
      }

      const { basePriceId, clientSeatPriceId, tabletSeatPriceId } = stripeEnv();
      if (!basePriceId) return res.status(503).json({ error: "Billing is not configured" });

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

      // If the user selected specific slot counts, update the office before checkout
      const requestedClients = typeof req.body.clientSlots === "number" ? Math.max(1, Math.min(30, req.body.clientSlots)) : null;
      const requestedTablets = typeof req.body.tabletSlots === "number" ? Math.max(0, Math.min(30, req.body.tabletSlots)) : null;
      if (requestedClients != null || requestedTablets != null) {
        const newClients = requestedClients ?? office.clientSlots;
        const newTablets = requestedTablets ?? office.tabletSlots;
        const newPrice = calculateMonthlyPrice(newClients, newTablets);
        await db.update(portalOffices).set({
          clientSlots: newClients,
          tabletSlots: newTablets,
          monthlyPriceCents: newPrice,
        }).where(eq(portalOffices.id, officeId));
        // Refresh office data for line item calculation
        office.clientSlots = newClients;
        office.tabletSlots = newTablets;
        office.monthlyPriceCents = newPrice;
      }

      const stripe = getStripe();

      // Create or retrieve Stripe customer. A stored customer ID can become
      // unusable if it was created under a different Stripe mode (e.g. a test-mode
      // customer that survives into live after switching keys) or was deleted in
      // the dashboard. Reusing such an ID makes checkout.sessions.create fail with
      // "No such customer". Verify it resolves in the current mode; drop it if not.
      let customerId = office.stripeCustomerId;
      if (customerId) {
        try {
          const existing = await retryStripeCall(() => stripe.customers.retrieve(customerId!));
          if ("deleted" in existing && existing.deleted) customerId = null;
        } catch (err) {
          if (err instanceof Stripe.errors.StripeError && err.code === "resource_missing") {
            customerId = null;
          } else {
            throw err;
          }
        }
      }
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

      // Build line items based on office's current slot configuration
      const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
        { price: basePriceId, quantity: 1 },
      ];

      const additionalClients = getAdditionalClientCount(office.clientSlots);
      if (additionalClients > 0 && clientSeatPriceId) {
        lineItems.push({ price: clientSeatPriceId, quantity: additionalClients });
      }

      if (office.tabletSlots > 0 && tabletSeatPriceId) {
        lineItems.push({ price: tabletSeatPriceId, quantity: office.tabletSlots });
      }

      // Determine trial end — if trial hasn't expired, capture payment but don't charge until trial ends
      const trialEndsAt = office.trialEndsAt;
      const now = Date.now();
      const trialStillActive = trialEndsAt && trialEndsAt.getTime() > now;

      const subscriptionData: Stripe.Checkout.SessionCreateParams.SubscriptionData = {};
      if (trialStillActive) {
        subscriptionData.trial_end = Math.floor(trialEndsAt!.getTime() / 1000);
      }

      const origin = `${req.protocol}://${req.get("host")}`;
      const sessionParams: Stripe.Checkout.SessionCreateParams = {
        customer: customerId!,
        mode: "subscription",
        ui_mode: "embedded",
        line_items: lineItems,
        subscription_data: subscriptionData,
        allow_promotion_codes: true,
        // Embedded mode uses return_url (full redirect after completion) in place of success_url/cancel_url.
        return_url: `${origin}/portal/billing?session_id={CHECKOUT_SESSION_ID}`,
        client_reference_id: officeId,
      };

      // If the user abandons checkout, Stripe will email them a recovery link
      // to a fresh hosted session (standard Stripe feature, no extra code).
      // NOTE: Stripe rejects after_expiration.recovery when combined with
      // subscription_data.trial_end, so only enable recovery when there is no
      // active trial (i.e. we aren't passing trial_end above).
      if (!trialStillActive) {
        sessionParams.after_expiration = {
          recovery: {
            enabled: true,
            allow_promotion_codes: true,
          },
        };
      }

      const session = await retryStripeCall(() =>
        stripe.checkout.sessions.create(sessionParams),
      );

      res.json({ clientSecret: session.client_secret });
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

          // Sync slot counts from the subscription quantities
          await syncSlotsFromSubscription(officeId, subscription);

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

        case "checkout.session.expired": {
          // User started checkout but didn't complete it. Stripe handles the recovery
          // email automatically (we set after_expiration.recovery.enabled above) — just
          // log for visibility. No DB update needed; no subscription was created.
          const session = event.data.object as Stripe.Checkout.Session;
          const officeId = session.client_reference_id;
          console.log(`[billing] checkout.session.expired — session=${session.id} officeId=${officeId ?? "unknown"}; Stripe will send recovery email.`);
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

            // Sync slot counts from subscription quantities (handles external changes via Stripe dashboard)
            await syncSlotsFromSubscription(office.id, subscription);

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

            // Notify the office owner
            try {
              const owner = await getOfficeOwner(office.id);
              if (owner) {
                const [officeData] = await db
                  .select({ name: portalOffices.name })
                  .from(portalOffices)
                  .where(eq(portalOffices.id, office.id))
                  .limit(1);
                sendCancellationEmail(owner.email, officeData?.name || "your practice", owner.firstName).catch(() => {});
              }
            } catch { /* fire-and-forget */ }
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
                cardExpiryNotifiedAt: null, // Reset — a successful charge implies any expiry warning is resolved
                lastPastDueNotifiedStage: null, // Reset dunning stage tracking
              })
              .where(eq(portalOffices.id, officeRow.id));

            await syncLicenseStatusFromSubscription(officeRow.id);

            // Send receipt for the first real charge (post-trial or immediate) and all renewals.
            // checkout.session.completed only sends a subscription confirmation, not a payment receipt.
            // The amount_paid > 0 guard skips $0 trial invoices.
            if (
              (invoice.billing_reason === "subscription_cycle" ||
                invoice.billing_reason === "subscription_create") &&
              invoice.amount_paid > 0
            ) {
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
              updates.lastPastDueNotifiedStage = "day1"; // Immediate email sent below
            }
            await db
              .update(portalOffices)
              .set(updates)
              .where(eq(portalOffices.id, office.id));

            await syncLicenseStatusFromSubscription(office.id);

            // Send immediate payment-failed email to office owner
            try {
              const owner = await getOfficeOwner(office.id);
              if (owner?.email) {
                const [officeData] = await db.select({ name: portalOffices.name }).from(portalOffices).where(eq(portalOffices.id, office.id)).limit(1);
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
