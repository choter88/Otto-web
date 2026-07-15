import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { CreditCard, ExternalLink, AlertTriangle, Clock, Minus, Plus, Monitor, Tablet, Shield, X } from "lucide-react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from "@stripe/react-stripe-js";
import PortalHeader from "../components/portal-header";
import { getCsrfHeader } from "@/lib/queryClient";

// Cache the Stripe instance by publishable key so we only call loadStripe once per key.
const stripePromiseCache = new Map<string, Promise<Stripe | null>>();
function getStripePromise(publishableKey: string): Promise<Stripe | null> {
  let p = stripePromiseCache.get(publishableKey);
  if (!p) {
    p = loadStripe(publishableKey);
    stripePromiseCache.set(publishableKey, p);
  }
  return p;
}

type PortalOffice = {
  id: string;
  name: string;
  status: string;
  subscriptionStatus: string | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  clientSlots: number;
  tabletSlots: number;
  pricingPhase: string | null;
  monthlyPriceCents: number | null;
};

async function portalFetch(url: string, options?: RequestInit) {
  const method = (options?.method || "GET").toString().toUpperCase();
  const isMutating = method !== "GET" && method !== "HEAD";
  return fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(isMutating ? getCsrfHeader(document.cookie) : {}),
      ...options?.headers,
    },
  });
}

function formatDate(iso: string | null): string {
  if (!iso) return "N/A";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function trialDaysRemaining(trialEndsAt: string | null): number {
  if (!trialEndsAt) return 0;
  const ms = new Date(trialEndsAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

function statusLabel(status: string | null): { text: string; color: string } {
  switch (status) {
    case "active":
      return { text: "Active", color: "text-green-700 bg-green-50 border-green-200" };
    case "trialing":
      return { text: "Free Trial", color: "text-blue-700 bg-blue-50 border-blue-200" };
    case "past_due":
      return { text: "Past Due", color: "text-amber-700 bg-amber-50 border-amber-200" };
    case "canceled":
      return { text: "Canceled", color: "text-red-700 bg-red-50 border-red-200" };
    case "unpaid":
      return { text: "Unpaid", color: "text-red-700 bg-red-50 border-red-200" };
    default:
      return { text: status || "No subscription", color: "text-gray-700 bg-gray-50 border-gray-200" };
  }
}

// ── Plan Configurator ─────────────────────────────────────────────────

function PlanConfigurator({
  clientSlots,
  tabletSlots,
  onClientChange,
  onTabletChange,
  suggestedClients,
}: {
  clientSlots: number;
  tabletSlots: number;
  onClientChange: (n: number) => void;
  onTabletChange: (n: number) => void;
  suggestedClients: number | null;
}) {
  const baseCents = 4000;
  const seatCents = 1000;
  const additionalClients = Math.max(0, clientSlots - 1);
  const totalCents = baseCents + additionalClients * seatCents + tabletSlots * seatCents;

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
      <h2 className="text-base font-semibold text-gray-900 mb-1">Choose Your Plan</h2>
      <p className="text-sm text-gray-500 mb-5">Select the number of workstations for your office.</p>

      <div className="space-y-4">
        <div className="flex items-center justify-between py-3 px-4 bg-gray-50 rounded-lg">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-100 flex items-center justify-center">
              <Monitor className="w-4.5 h-4.5 text-indigo-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">Client Workstations</p>
              <p className="text-xs text-gray-500">
                1 included in base
                {suggestedClients != null && suggestedClients > 1 && (
                  <span className="text-indigo-600"> · {suggestedClients} currently connected</span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onClientChange(Math.max(1, clientSlots - 1))}
              disabled={clientSlots <= 1}
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-8 text-center text-sm font-bold text-gray-900 tabular-nums">{clientSlots}</span>
            <button
              type="button"
              onClick={() => onClientChange(Math.min(30, clientSlots + 1))}
              disabled={clientSlots >= 30}
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between py-3 px-4 bg-gray-50 rounded-lg">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-100 flex items-center justify-center">
              <Tablet className="w-4.5 h-4.5 text-emerald-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">Tablets</p>
              <p className="text-xs text-gray-500">Optional lab display boards</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTabletChange(Math.max(0, tabletSlots - 1))}
              disabled={tabletSlots <= 0}
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-8 text-center text-sm font-bold text-gray-900 tabular-nums">{tabletSlots}</span>
            <button
              type="button"
              onClick={() => onTabletChange(Math.min(30, tabletSlots + 1))}
              disabled={tabletSlots >= 30}
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Price breakdown */}
      <div className="mt-5 pt-4 border-t border-gray-100 space-y-1.5 text-sm">
        <div className="flex justify-between text-gray-500">
          <span>Base (Host + 1 Client)</span>
          <span>$40/mo</span>
        </div>
        {additionalClients > 0 && (
          <div className="flex justify-between text-gray-500">
            <span>{additionalClients} additional client{additionalClients !== 1 ? "s" : ""} x $10</span>
            <span>${additionalClients * 10}/mo</span>
          </div>
        )}
        {tabletSlots > 0 && (
          <div className="flex justify-between text-gray-500">
            <span>{tabletSlots} tablet{tabletSlots !== 1 ? "s" : ""} x $10</span>
            <span>${tabletSlots * 10}/mo</span>
          </div>
        )}
        <div className="flex justify-between font-semibold text-gray-900 pt-2 border-t border-gray-100">
          <span>Total</span>
          <span>${(totalCents / 100).toFixed(2)}/mo</span>
        </div>
      </div>
    </div>
  );
}

// ── Main Billing Page ─────────────────────────────────────────────────

export default function PortalBilling() {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkoutClientSecret, setCheckoutClientSecret] = useState<string | null>(null);
  const [selectedClients, setSelectedClients] = useState<number | null>(null);
  const [selectedTablets, setSelectedTablets] = useState<number | null>(null);
  const autoCheckoutFiredRef = useRef(false);
  const queryClient = useQueryClient();

  // Fetch the publishable key from the server once on mount.
  const configQuery = useQuery<{ publishableKey: string }>({
    queryKey: ["/portal/api/billing/config"],
    queryFn: async () => {
      const res = await portalFetch("/portal/api/billing/config");
      if (!res.ok) throw new Error("Failed to load billing config");
      return res.json();
    },
    staleTime: Infinity,
  });

  const stripePromise = useMemo(() => {
    const key = configQuery.data?.publishableKey;
    return key ? getStripePromise(key) : null;
  }, [configQuery.data?.publishableKey]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("session_id")) return;
    window.history.replaceState({}, "", window.location.pathname);

    let attempts = 0;
    const poll = setInterval(async () => {
      attempts++;
      await queryClient.invalidateQueries({ queryKey: ["/portal/api/offices"] });
      const data = queryClient.getQueryData<PortalOffice[]>(["/portal/api/offices"]);
      const status = data?.[0]?.subscriptionStatus;
      if (status && status !== "trialing") {
        localStorage.setItem("otto_subscription_updated", String(Date.now()));
        clearInterval(poll);
        return;
      }
      if (attempts >= 10) clearInterval(poll);
    }, 3000);
    return () => clearInterval(poll);
  }, [queryClient]);

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === "otto_subscription_updated") {
        queryClient.invalidateQueries({ queryKey: ["/portal/api/offices"] });
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [queryClient]);

  const officesQuery = useQuery<PortalOffice[]>({
    queryKey: ["/portal/api/offices"],
    queryFn: async () => {
      const res = await portalFetch("/portal/api/offices");
      if (!res.ok) throw new Error("Failed to load offices");
      return res.json();
    },
  });

  const offices = officesQuery.data ?? [];
  const office = offices[0];

  const officeDetailQuery = useQuery<{ host: { metrics: any } | null }>({
    queryKey: ["/portal/api/offices", office?.id],
    queryFn: async () => {
      const res = await portalFetch(`/portal/api/offices/${office!.id}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: !!office?.id,
  });

  const hostMetrics = officeDetailQuery.data?.host?.metrics;
  const connectedClients = hostMetrics?.clientCount ?? null;
  const connectedTablets = hostMetrics?.tabletCount ?? 0;

  const clientSlots = selectedClients ?? Math.max(connectedClients ?? office?.clientSlots ?? 1, 1);
  const tabletSlots = selectedTablets ?? (connectedTablets > 0 ? connectedTablets : office?.tabletSlots ?? 0);

  // Auto-trigger checkout when deep-linked from the desktop app (?autocheckout=1).
  // Fires once per page load, only if the office is trialing/expired without an active subscription.
  useEffect(() => {
    if (autoCheckoutFiredRef.current) return;
    if (!office) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("autocheckout") !== "1") return;

    const subStatus = office.subscriptionStatus;
    const hasActiveSub = !!office.stripeSubscriptionId && (subStatus === "active" || subStatus === "past_due");
    if (hasActiveSub) {
      // User already has a live subscription — don't re-open checkout.
      params.delete("autocheckout");
      const qs = params.toString();
      window.history.replaceState({}, "", window.location.pathname + (qs ? `?${qs}` : ""));
      return;
    }

    autoCheckoutFiredRef.current = true;
    params.delete("autocheckout");
    const qs = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (qs ? `?${qs}` : ""));
    startCheckout();
  }, [office]);

  async function startCheckout() {
    if (!office) return;
    // Don't create a checkout session we can't render. Without a publishable key
    // (config 503 / not set), the embedded checkout can't mount and the page
    // would silently blank after the plan picker hides. Fail loudly instead.
    if (!configQuery.data?.publishableKey) {
      setError("Payments aren't fully set up yet. Please refresh and try again — if this keeps happening, contact support.");
      return;
    }
    setLoading("checkout");
    setError(null);
    try {
      const res = await portalFetch("/portal/api/billing/create-checkout-session", {
        method: "POST",
        body: JSON.stringify({ officeId: office.id, clientSlots, tabletSlots }),
      });
      const data = await res.json();
      if (data.clientSecret) {
        setCheckoutClientSecret(data.clientSecret);
      } else {
        setError(data.error || "Failed to start checkout");
      }
    } finally {
      setLoading(null);
    }
  }

  function cancelCheckout() {
    // User clicked "Back" on the embedded checkout — dismiss the session.
    // The Stripe session remains open server-side until it expires, which lets
    // Stripe's after_expiration.recovery email catch abandoned carts.
    setCheckoutClientSecret(null);
  }

  async function handleManageBilling() {
    if (!office) return;
    setLoading("manage");
    setError(null);
    try {
      const res = await portalFetch("/portal/api/billing/create-portal-session", {
        method: "POST",
        body: JSON.stringify({ officeId: office.id }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        setError(data.error || "Failed to open billing portal");
      }
    } finally {
      setLoading(null);
    }
  }

  if (officesQuery.isLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <PortalHeader />
        <div className="flex items-center justify-center py-32">
          <div className="text-gray-400">Loading...</div>
        </div>
      </div>
    );
  }

  if (!office) {
    return (
      <div className="min-h-screen bg-gray-50">
        <PortalHeader />
        <div className="max-w-xl mx-auto px-6 py-16 text-center">
          <p className="text-gray-500">No office found. Create an office first from the dashboard.</p>
        </div>
      </div>
    );
  }

  const subStatus = office.subscriptionStatus;
  const status = statusLabel(subStatus);
  const hasSubscription = !!office.stripeSubscriptionId;
  const isTrialing = subStatus === "trialing" || (!hasSubscription && !!office.trialEndsAt);
  const isActive = subStatus === "active";
  const isCanceledOrUnpaid = subStatus === "canceled" || subStatus === "unpaid";
  const isPastDue = subStatus === "past_due";
  const hasStripeCustomer = !!office.stripeCustomerId;
  const daysLeft = trialDaysRemaining(office.trialEndsAt);
  const trialExpired = isTrialing && office.trialEndsAt && daysLeft === 0;

  return (
    <div className="min-h-screen bg-gray-50">
      <PortalHeader />

      <main className="max-w-xl mx-auto px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Billing</h1>
          <p className="text-sm text-gray-500 mt-1">{office.name}</p>
        </div>

        <div className="space-y-5">
          {/* ── Trial callout ──────────────────────────────────── */}
          {isTrialing && !trialExpired && (
            <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50 p-5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                  <Clock className="w-4.5 h-4.5 text-blue-600" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-blue-900">
                    {office.trialEndsAt
                      ? `${daysLeft} day${daysLeft !== 1 ? "s" : ""} left in your free trial`
                      : "You're on a free trial"}
                  </p>
                  <p className="text-sm text-blue-700 mt-0.5">
                    Add a payment method to keep Otto running after {office.trialEndsAt ? formatDate(office.trialEndsAt) : "your trial ends"}.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ── Trial expired ─────────────────────────────────── */}
          {trialExpired && (
            <div className="rounded-xl border border-red-200 bg-gradient-to-br from-red-50 to-orange-50 p-5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-red-100 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4.5 h-4.5 text-red-600" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-red-900">Your free trial has ended</p>
                  <p className="text-sm text-red-700 mt-0.5">Subscribe to restore access to your Otto dashboard.</p>
                </div>
              </div>
            </div>
          )}

          {/* ── Past due ──────────────────────────────────────── */}
          {isPastDue && (
            <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50 p-5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4.5 h-4.5 text-amber-600" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-amber-900">Payment past due</p>
                  <p className="text-sm text-amber-700 mt-0.5">Please update your payment method to avoid losing access.</p>
                </div>
              </div>
            </div>
          )}

          {/* ── Plan configurator (hidden during embedded checkout) ── */}
          {!isActive && !isPastDue && !checkoutClientSecret && (
            <PlanConfigurator
              clientSlots={clientSlots}
              tabletSlots={tabletSlots}
              onClientChange={setSelectedClients}
              onTabletChange={setSelectedTablets}
              suggestedClients={connectedClients}
            />
          )}

          {/* ── Embedded Stripe Checkout ────────────────────────── */}
          {checkoutClientSecret && stripePromise && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 bg-gray-50">
                <h2 className="text-sm font-semibold text-gray-900">Complete your subscription</h2>
                <button
                  type="button"
                  onClick={cancelCheckout}
                  className="inline-flex items-center gap-1 text-xs text-gray-600 hover:text-gray-900"
                  data-testid="button-cancel-checkout"
                >
                  <X className="w-3.5 h-3.5" />
                  Back
                </button>
              </div>
              <div className="p-2">
                <EmbeddedCheckoutProvider
                  stripe={stripePromise}
                  options={{ clientSecret: checkoutClientSecret }}
                >
                  <EmbeddedCheckout />
                </EmbeddedCheckoutProvider>
              </div>
            </div>
          )}

          {/* Session created but Stripe.js couldn't load (e.g. publishable key
              not configured). Surface it instead of leaving a blank page. */}
          {checkoutClientSecret && !stripePromise && (
            <div className="flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 px-4 py-3">
              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-xs text-red-600">Couldn't load the secure payment form. Please refresh the page and try again. If this keeps happening, contact support.</p>
                <button
                  type="button"
                  onClick={cancelCheckout}
                  className="mt-2 text-xs font-medium text-red-700 underline"
                  data-testid="button-checkout-back"
                >
                  Back
                </button>
              </div>
            </div>
          )}

          {/* ── Subscription info ─────────────────────────────── */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-gray-900">Subscription</h2>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${status.color}`}>
                {status.text}
              </span>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Configuration</dt>
                <dd className="text-gray-900 font-medium">
                  Host + {office.clientSlots ?? 1} Client{(office.clientSlots ?? 1) !== 1 ? "s" : ""}
                  {(office.tabletSlots ?? 0) > 0 ? ` + ${office.tabletSlots} Tablet${office.tabletSlots !== 1 ? "s" : ""}` : ""}
                </dd>
              </div>

              <div className="flex justify-between">
                <dt className="text-gray-500">Monthly price</dt>
                <dd className="text-gray-900 font-medium">
                  ${((office.monthlyPriceCents ?? 4000) / 100).toFixed(2)}/mo
                </dd>
              </div>

              {isTrialing && office.trialEndsAt && (
                <div className="flex justify-between">
                  <dt className="text-gray-500">Trial ends</dt>
                  <dd className="text-gray-900 font-medium">{formatDate(office.trialEndsAt)}</dd>
                </div>
              )}

              {isActive && office.currentPeriodEnd && (
                <div className="flex justify-between">
                  <dt className="text-gray-500">Next billing date</dt>
                  <dd className="text-gray-900 font-medium">{formatDate(office.currentPeriodEnd)}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* ── Actions ───────────────────────────────────────── */}
          <div className="space-y-3">
            {!isActive && !isPastDue && !checkoutClientSecret && (
              <button
                onClick={startCheckout}
                disabled={loading === "checkout" || configQuery.isLoading}
                data-testid="button-start-subscription"
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 disabled:opacity-50 shadow-sm transition-colors"
              >
                <CreditCard className="w-4 h-4" />
                {loading === "checkout"
                  ? "Loading checkout..."
                  : trialExpired ? "Subscribe Now" : isCanceledOrUnpaid ? "Reactivate Subscription" : "Add Payment Method"}
              </button>
            )}

            {hasStripeCustomer && (isActive || isPastDue) && (
              <button
                onClick={handleManageBilling}
                disabled={loading === "manage"}
                data-testid="button-manage-billing"
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 shadow-sm transition-colors"
              >
                <CreditCard className="w-4 h-4" />
                {loading === "manage" ? "Opening..." : "Manage Billing"}
                <ExternalLink className="w-3 h-3 ml-1" />
              </button>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 px-4 py-3">
              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <p className="text-xs text-red-600">{error}</p>
            </div>
          )}

          {/* ── Security note ─────────────────────────────────── */}
          <div className="flex items-start gap-2.5 pt-2">
            <Shield className="w-4 h-4 text-gray-300 shrink-0 mt-0.5" />
            <p className="text-xs text-gray-400">
              Payments are processed securely by Stripe. Otto never stores your card information.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

/**
 * Banner shown on the dashboard when billing needs attention.
 */
export function BillingBanner({ offices }: { offices: Array<{ subscriptionStatus: string | null; trialEndsAt: string | null }> }) {
  const office = offices[0];
  if (!office) return null;

  const isPastDue = office.subscriptionStatus === "past_due";
  const isTrialing = office.subscriptionStatus === "trialing" || office.subscriptionStatus === null;
  const daysLeft = trialDaysRemaining(office.trialEndsAt);
  // Banner shows only in the last 3 days of trial to avoid always-on blindness;
  // past_due is always urgent and always shown.
  const trialEndingSoon = isTrialing && office.trialEndsAt && daysLeft <= 3;

  if (!isPastDue && !trialEndingSoon) return null;

  const daysText = daysLeft === 0
    ? "today"
    : daysLeft === 1
    ? "tomorrow"
    : `in ${daysLeft} days`;

  return (
    <div className={`rounded-lg border p-4 mb-6 flex items-start gap-3 ${
      isPastDue ? "bg-amber-50 border-amber-200" : "bg-blue-50 border-blue-200"
    }`}>
      <AlertTriangle className={`w-5 h-5 flex-shrink-0 mt-0.5 ${isPastDue ? "text-amber-600" : "text-blue-600"}`} />
      <div>
        <p className={`text-sm font-medium ${isPastDue ? "text-amber-800" : "text-blue-800"}`}>
          {isPastDue
            ? "Your payment is past due. Update your billing information to keep Otto running."
            : `Your free trial ends ${daysText}. Add a payment method to continue using Otto.`
          }
        </p>
        <Link
          href="/billing"
          className={`text-sm font-medium underline mt-1 inline-block ${isPastDue ? "text-amber-700" : "text-blue-700"}`}
        >
          Go to Billing
        </Link>
      </div>
    </div>
  );
}
