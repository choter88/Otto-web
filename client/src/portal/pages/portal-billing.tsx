import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowLeft, CreditCard, ExternalLink, AlertTriangle } from "lucide-react";

type PortalOffice = {
  id: string;
  name: string;
  status: string;
  subscriptionStatus: string | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  stripeCustomerId: string | null;
  planTier: string | null;
};

async function portalFetch(url: string, options?: RequestInit) {
  return fetch(url, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options?.headers },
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
      return { text: status || "Unknown", color: "text-gray-700 bg-gray-50 border-gray-200" };
  }
}

export default function PortalBilling() {
  const [loading, setLoading] = useState<string | null>(null);

  const officesQuery = useQuery<PortalOffice[]>({
    queryKey: ["/portal/api/offices"],
    queryFn: async () => {
      const res = await portalFetch("/portal/api/offices");
      if (!res.ok) throw new Error("Failed to load offices");
      return res.json();
    },
  });

  const offices = officesQuery.data ?? [];
  const office = offices[0]; // Primary office

  async function handleManageBilling() {
    if (!office) return;
    setLoading("manage");
    try {
      const res = await portalFetch("/portal/api/billing/create-portal-session", {
        method: "POST",
        body: JSON.stringify({ officeId: office.id }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        alert(data.error || "Failed to open billing portal");
      }
    } finally {
      setLoading(null);
    }
  }

  async function handleReactivate() {
    if (!office) return;
    setLoading("reactivate");
    try {
      const res = await portalFetch("/portal/api/billing/create-checkout-session", {
        method: "POST",
        body: JSON.stringify({ officeId: office.id }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        alert(data.error || "Failed to start checkout");
      }
    } finally {
      setLoading(null);
    }
  }

  if (officesQuery.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!office) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-2xl mx-auto">
          <Link href="/dashboard" className="inline-flex items-center text-sm text-gray-500 hover:text-gray-700 mb-6">
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to Dashboard
          </Link>
          <p className="text-gray-600">No office found. Create an office first from the dashboard.</p>
        </div>
      </div>
    );
  }

  const status = statusLabel(office.subscriptionStatus);
  const isCanceledOrUnpaid = office.subscriptionStatus === "canceled" || office.subscriptionStatus === "unpaid";
  const isTrialing = office.subscriptionStatus === "trialing";
  const hasStripeCustomer = !!office.stripeCustomerId;

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-2xl mx-auto">
        <Link href="/dashboard" className="inline-flex items-center text-sm text-gray-500 hover:text-gray-700 mb-6">
          <ArrowLeft className="w-4 h-4 mr-1" /> Back to Dashboard
        </Link>

        <h1 className="text-2xl font-bold text-gray-900 mb-1">Billing</h1>
        <p className="text-gray-500 mb-8">{office.name}</p>

        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Subscription</h2>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${status.color}`}>
              {status.text}
            </span>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">Plan</dt>
              <dd className="text-gray-900 font-medium capitalize">{office.planTier || "Standard"}</dd>
            </div>

            {isTrialing && office.trialEndsAt && (
              <div className="flex justify-between">
                <dt className="text-gray-500">Trial ends</dt>
                <dd className="text-gray-900 font-medium">{formatDate(office.trialEndsAt)}</dd>
              </div>
            )}

            {!isTrialing && office.currentPeriodEnd && (
              <div className="flex justify-between">
                <dt className="text-gray-500">Next billing date</dt>
                <dd className="text-gray-900 font-medium">{formatDate(office.currentPeriodEnd)}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="space-y-3">
          {hasStripeCustomer && !isCanceledOrUnpaid && (
            <button
              onClick={handleManageBilling}
              disabled={loading === "manage"}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <CreditCard className="w-4 h-4" />
              {loading === "manage" ? "Opening..." : "Manage Billing"}
              <ExternalLink className="w-3 h-3 ml-1" />
            </button>
          )}

          {isCanceledOrUnpaid && (
            <button
              onClick={handleReactivate}
              disabled={loading === "reactivate"}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 border border-blue-600 rounded-lg text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading === "reactivate" ? "Opening checkout..." : "Reactivate Subscription"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Banner component to show on the dashboard when billing needs attention.
 * Import and render this at the top of the dashboard page.
 */
export function BillingBanner({ offices }: { offices: Array<{ subscriptionStatus: string | null; trialEndsAt: string | null }> }) {
  const office = offices[0];
  if (!office) return null;

  const isPastDue = office.subscriptionStatus === "past_due";
  const isTrialing = office.subscriptionStatus === "trialing";
  const trialEndingSoon =
    isTrialing &&
    office.trialEndsAt &&
    new Date(office.trialEndsAt).getTime() - Date.now() < 3 * 24 * 60 * 60 * 1000;

  if (!isPastDue && !trialEndingSoon) return null;

  return (
    <div className={`rounded-lg border p-4 mb-6 flex items-start gap-3 ${
      isPastDue
        ? "bg-amber-50 border-amber-200"
        : "bg-blue-50 border-blue-200"
    }`}>
      <AlertTriangle className={`w-5 h-5 flex-shrink-0 mt-0.5 ${isPastDue ? "text-amber-600" : "text-blue-600"}`} />
      <div>
        <p className={`text-sm font-medium ${isPastDue ? "text-amber-800" : "text-blue-800"}`}>
          {isPastDue
            ? "Your payment is past due. Update your billing information to keep Otto running."
            : `Your free trial ends ${formatDate(office.trialEndsAt)}. Add a payment method to continue using Otto.`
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
