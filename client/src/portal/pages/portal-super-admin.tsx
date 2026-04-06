import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { usePortalAuth } from "../hooks/use-portal-auth";
import PortalHeader from "../components/portal-header";
import { Redirect } from "wouter";
import {
  Building2,
  TrendingUp,
  CreditCard,
  AlertTriangle,
  Activity,
  ChevronDown,
  ChevronRight,
  Clock,
  Trash2,
} from "lucide-react";

// --- Types ---

type OverviewData = {
  growth: {
    total: number;
    newThisMonth: number;
    newLastMonth: number;
  };
  conversion: {
    paying: number;
    trialing: number;
    canceled: number;
    conversionRate: number | null;
  };
  churn: {
    pastDue: number;
    staleHosts: number;
    disabled: number;
    canceled: number;
    atRisk: number;
  };
  engagement: {
    activeHosts: number;
    neverActivated: number;
    avgJobsPerOffice: number | null;
  };
};

type HostInfo = {
  id: string;
  appVersion: string | null;
  lastCheckinAt: string | null;
  activatedAt: string | null;
  lastSeenIp: string | null;
  activeJobs: number | null;
  archivedJobs: number | null;
  totalUsers: number | null;
  clientCount: number | null;
  platform: string | null;
};

type OfficeRow = {
  id: string;
  name: string;
  status: string;
  subscriptionStatus: string;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  clientSlots: number;
  tabletSlots: number;
  pricingPhase: string;
  monthlyPriceCents: number;
  createdAt: string;
  adminCount: number;
  host: HostInfo | null;
};

type OfficeDetail = {
  office: {
    id: string;
    name: string;
    status: string;
    subscriptionStatus: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    clientSlots: number;
    tabletSlots: number;
    pricingPhase: string;
    monthlyPriceCents: number;
    createdAt: string;
  };
  hosts: Array<HostInfo & { deactivatedAt: string | null }>;
  admins: Array<{ userId: string; role: string; email: string; firstName: string | null; lastName: string | null }>;
  auditEvents: Array<{ id: string; eventType: string; metadata: any; createdAt: string }>;
};

// --- Helpers ---

function relativeTime(dateStr: string | null): string {
  if (!dateStr) return "Never";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    trialing: "bg-blue-100 text-blue-700",
    active: "bg-green-100 text-green-700",
    past_due: "bg-red-100 text-red-700",
    canceled: "bg-gray-100 text-gray-500",
    ACTIVE: "bg-green-100 text-green-700",
    DISABLED: "bg-gray-100 text-gray-500",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${colors[status] || "bg-gray-100 text-gray-600"}`}>
      {status}
    </span>
  );
}

// --- Metric Tiles ---

function MetricTile({
  icon: Icon,
  iconColor,
  label,
  value,
  subLines,
}: {
  icon: React.ElementType;
  iconColor: string;
  label: string;
  value: string | number;
  subLines: Array<{ text: string; color?: string }>;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
      <div className="flex items-center gap-3 mb-3">
        <Icon className={`h-5 w-5 ${iconColor}`} />
        <span className="text-sm font-medium text-gray-500">{label}</span>
      </div>
      <div className="text-3xl font-bold text-gray-900 tabular-nums">{value}</div>
      <div className="mt-2 space-y-0.5">
        {subLines.map((line, i) => (
          <div key={i} className={`text-xs ${line.color || "text-gray-400"}`}>{line.text}</div>
        ))}
      </div>
    </div>
  );
}

function OverviewCards({ data }: { data: OverviewData }) {
  const { growth, conversion, churn, engagement } = data;

  // Growth trend arrow
  const growthDelta = growth.newThisMonth - growth.newLastMonth;
  const growthTrend = growthDelta > 0 ? `+${growthDelta} vs last month` : growthDelta < 0 ? `${growthDelta} vs last month` : "same as last month";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      {/* Tile 1: Growth */}
      <MetricTile
        icon={TrendingUp}
        iconColor="text-blue-600"
        label="Growth"
        value={growth.total}
        subLines={[
          { text: `+${growth.newThisMonth} new this month`, color: growth.newThisMonth > 0 ? "text-green-600" : "text-gray-400" },
          { text: growthTrend },
        ]}
      />

      {/* Tile 2: Conversion & Revenue */}
      <MetricTile
        icon={CreditCard}
        iconColor="text-green-600"
        label="Conversion"
        value={conversion.conversionRate != null ? `${conversion.conversionRate}%` : "—"}
        subLines={[
          { text: `${conversion.paying} paying · ${conversion.trialing} trialing` },
          { text: `${conversion.canceled} canceled`, color: conversion.canceled > 0 ? "text-red-500" : "text-gray-400" },
        ]}
      />

      {/* Tile 3: Churn & Risk */}
      <MetricTile
        icon={AlertTriangle}
        iconColor={churn.atRisk > 0 ? "text-red-600" : "text-gray-400"}
        label="Churn & Risk"
        value={churn.atRisk}
        subLines={[
          { text: `${churn.pastDue} past due · ${churn.staleHosts} stale`, color: churn.atRisk > 0 ? "text-red-500" : "text-gray-400" },
          { text: `${churn.canceled} canceled · ${churn.disabled} disabled` },
        ]}
      />

      {/* Tile 4: Engagement */}
      <MetricTile
        icon={Activity}
        iconColor="text-indigo-600"
        label="Engagement"
        value={engagement.activeHosts}
        subLines={[
          { text: `${engagement.avgJobsPerOffice ?? "—"} avg jobs/office` },
          { text: `${engagement.neverActivated} never activated`, color: engagement.neverActivated > 0 ? "text-amber-600" : "text-gray-400" },
        ]}
      />
    </div>
  );
}

// --- Office Detail Panel ---

function OfficeDetailPanel({ officeId, onDelete }: { officeId: string; onDelete: (id: string, name: string) => void }) {
  const { data, isLoading } = useQuery<OfficeDetail>({
    queryKey: ["/portal/api/super-admin/offices", officeId],
    queryFn: async () => {
      const res = await fetch(`/portal/api/super-admin/offices/${officeId}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
  });

  if (isLoading) return <div className="p-4 text-gray-400 text-sm">Loading...</div>;
  if (!data) return null;

  return (
    <div className="p-4 bg-gray-50 border-t border-gray-100 space-y-4">
      {/* Admins */}
      <div>
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Admins</h4>
        <div className="flex flex-wrap gap-2">
          {data.admins.map((a) => (
            <span key={a.userId} className="inline-flex items-center gap-1 bg-white border border-gray-200 rounded-full px-3 py-1 text-xs">
              {a.firstName || a.email} <span className="text-gray-400">({a.role})</span>
            </span>
          ))}
        </div>
      </div>

      {/* Plan & Pricing */}
      <div>
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Plan</h4>
        <div className="flex flex-wrap gap-3 text-xs">
          <span className="bg-white border border-gray-200 rounded-full px-3 py-1">
            {data.office.clientSlots} Client{data.office.clientSlots !== 1 ? "s" : ""} + {data.office.tabletSlots} Tablet{data.office.tabletSlots !== 1 ? "s" : ""}
          </span>
          <span className="bg-white border border-gray-200 rounded-full px-3 py-1">
            ${(data.office.monthlyPriceCents / 100).toFixed(2)}/mo
          </span>
          <span className={`rounded-full px-3 py-1 ${
            data.office.pricingPhase === "founding" ? "bg-amber-50 text-amber-700 border border-amber-200" :
            data.office.pricingPhase === "early" ? "bg-blue-50 text-blue-700 border border-blue-200" :
            "bg-white border border-gray-200 text-gray-600"
          }`}>
            {data.office.pricingPhase}
          </span>
        </div>
      </div>

      {/* Host History */}
      <div>
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Host History</h4>
        <div className="space-y-1">
          {data.hosts.map((h) => (
            <div key={h.id} className="flex items-center gap-3 text-xs bg-white border border-gray-200 rounded-lg px-3 py-2">
              <span className={`w-2 h-2 rounded-full ${h.deactivatedAt ? "bg-gray-300" : "bg-green-500"}`} />
              <span className="font-mono">{h.appVersion || "?"}</span>
              <span className="text-gray-400">Activated {relativeTime(h.activatedAt)}</span>
              {h.deactivatedAt && <span className="text-red-400">Deactivated {relativeTime(h.deactivatedAt)}</span>}
              {h.lastSeenIp && <span className="text-gray-400 ml-auto">{h.lastSeenIp}</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Recent Audit Events */}
      {data.auditEvents.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Recent Events</h4>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {data.auditEvents.slice(0, 20).map((e) => (
              <div key={e.id} className="flex items-center gap-3 text-xs text-gray-600">
                <span className="text-gray-400 w-16 shrink-0">{relativeTime(e.createdAt)}</span>
                <span className="font-medium">{e.eventType.replace(/_/g, " ")}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Delete Office */}
      <div className="pt-3 border-t border-gray-200">
        <button
          type="button"
          onClick={() => onDelete(data.office.id, data.office.name)}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete Office
        </button>
      </div>
    </div>
  );
}

// --- Delete Confirmation ---

function DeleteConfirmModal({
  officeName,
  onConfirm,
  onCancel,
  isDeleting,
}: {
  officeName: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDeleting: boolean;
}) {
  const [typed, setTyped] = useState("");
  const match = typed.trim().toLowerCase() === officeName.trim().toLowerCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Delete Office</h3>
        <p className="text-sm text-gray-600 mb-4">
          This will permanently delete <strong>{officeName}</strong> and all associated data (hosts, admins, audit events). This action cannot be undone.
        </p>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Type the office name to confirm:
        </label>
        <input
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={officeName}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
          autoFocus
        />
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!match || isDeleting}
            className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
          >
            {isDeleting ? "Deleting..." : "Delete Permanently"}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Offices Table ---

function OfficesTable({ offices, onDelete }: { offices: OfficeRow[]; onDelete: (id: string, name: string) => void }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <table className="w-full text-sm table-fixed">
        <colgroup>
          <col className="w-8" />
          <col style={{ width: "28%" }} />
          <col className="w-24" />
          <col className="w-20" />
          <col className="w-28" />
          <col className="w-20" />
          <col className="w-20" />
          <col className="w-16" />
        </colgroup>
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200">
            <th className="px-3 py-3"></th>
            <th className="text-left px-3 py-3 font-medium text-gray-500">Office</th>
            <th className="text-left px-3 py-3 font-medium text-gray-500">Subscription</th>
            <th className="text-right px-3 py-3 font-medium text-gray-500">Plan</th>
            <th className="text-left px-3 py-3 font-medium text-gray-500">Version</th>
            <th className="text-left px-3 py-3 font-medium text-gray-500">Last Check-in</th>
            <th className="text-right px-3 py-3 font-medium text-gray-500">Active</th>
            <th className="text-right px-3 py-3 font-medium text-gray-500">Archived</th>
            <th className="text-right px-3 py-3 font-medium text-gray-500">Clients</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {offices.map((o) => {
            const isExpanded = expandedId === o.id;
            const checkinAge = o.host?.lastCheckinAt
              ? Date.now() - new Date(o.host.lastCheckinAt).getTime()
              : Infinity;
            const isStale = checkinAge > 7 * 24 * 60 * 60 * 1000;

            return (
              <tr key={o.id} className="group">
                <td colSpan={8} className="p-0">
                  <div
                    className="grid cursor-pointer hover:bg-gray-50 transition-colors"
                    style={{ gridTemplateColumns: "2rem 28% 6rem 5rem 7rem 5rem 5rem 4rem" }}
                    onClick={() => setExpandedId(isExpanded ? null : o.id)}
                  >
                    <div className="px-3 py-3 flex items-center">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-gray-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-gray-400" />
                      )}
                    </div>
                    <div className="px-3 py-3 min-w-0">
                      <div className="font-medium text-gray-900 truncate">{o.name}</div>
                      <div className="text-xs text-gray-400">{o.adminCount} admin{o.adminCount !== 1 ? "s" : ""}</div>
                    </div>
                    <div className="px-3 py-3 flex items-center">
                      <StatusBadge status={o.subscriptionStatus} />
                    </div>
                    <div className="px-3 py-3 flex items-center justify-end text-xs text-gray-600">
                      <span title={`${o.clientSlots}C + ${o.tabletSlots}T • ${o.pricingPhase}`}>
                        ${(o.monthlyPriceCents / 100).toFixed(0)}
                        {o.pricingPhase === "founding" && <span className="ml-0.5 text-amber-500">F</span>}
                        {o.pricingPhase === "early" && <span className="ml-0.5 text-blue-500">E</span>}
                      </span>
                    </div>
                    <div className="px-3 py-3 flex items-center font-mono text-xs text-gray-600">
                      {o.host?.appVersion || <span className="text-gray-300">&mdash;</span>}
                    </div>
                    <div className="px-3 py-3 flex items-center">
                      {o.host ? (
                        <span className={`text-xs ${isStale ? "text-red-500" : "text-gray-600"}`}>
                          {isStale && <AlertTriangle className="h-3 w-3 inline mr-1" />}
                          {relativeTime(o.host.lastCheckinAt)}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-300">No host</span>
                      )}
                    </div>
                    <div className="px-3 py-3 flex items-center justify-end text-xs text-gray-600">
                      {o.host?.activeJobs != null ? (
                        <span className="font-medium">{o.host.activeJobs}</span>
                      ) : (
                        <span className="text-gray-300">&mdash;</span>
                      )}
                    </div>
                    <div className="px-3 py-3 flex items-center justify-end text-xs text-gray-400">
                      {o.host?.archivedJobs != null ? (
                        <span>{o.host.archivedJobs}</span>
                      ) : (
                        <span className="text-gray-300">&mdash;</span>
                      )}
                    </div>
                    <div className="px-3 py-3 flex items-center justify-end text-xs text-gray-600">
                      {o.host?.clientCount != null && o.host.clientCount > 0 ? (
                        <span>{o.host.clientCount}</span>
                      ) : (
                        <span className="text-gray-300">&mdash;</span>
                      )}
                    </div>
                  </div>
                  {isExpanded && <OfficeDetailPanel officeId={o.id} onDelete={onDelete} />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {offices.length === 0 && (
        <div className="text-center py-12 text-gray-400">No offices yet</div>
      )}
    </div>
  );
}

// --- Main Page ---

export default function PortalSuperAdmin() {
  const { user, isLoading: authLoading } = usePortalAuth();
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const overviewQuery = useQuery<OverviewData>({
    queryKey: ["/portal/api/super-admin/overview"],
    queryFn: async () => {
      const res = await fetch("/portal/api/super-admin/overview", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    enabled: !!user?.isSuperAdmin,
    refetchInterval: 60000,
  });

  const officesQuery = useQuery<{ offices: OfficeRow[]; pagination: { page: number; limit: number; total: number } }>({
    queryKey: ["/portal/api/super-admin/offices"],
    queryFn: async () => {
      const res = await fetch("/portal/api/super-admin/offices?limit=100", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    enabled: !!user?.isSuperAdmin,
    refetchInterval: 60000,
  });

  const deleteMutation = useMutation({
    mutationFn: async (officeId: string) => {
      const res = await fetch(`/portal/api/super-admin/offices/${officeId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to delete");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/portal/api/super-admin/offices"] });
      queryClient.invalidateQueries({ queryKey: ["/portal/api/super-admin/overview"] });
      setDeleteTarget(null);
    },
  });

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50"><div className="text-gray-500">Loading...</div></div>;
  }

  if (!user?.isSuperAdmin) {
    return <Redirect to="/dashboard" />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <PortalHeader />
      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Platform Admin</h1>
            <p className="text-sm text-gray-500 mt-1">Monitor all Otto installations across offices</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <Clock className="h-3.5 w-3.5" />
            Auto-refreshes every 60s
          </div>
        </div>

        {overviewQuery.data && <OverviewCards data={overviewQuery.data} />}

        <h2 className="text-lg font-semibold text-gray-900 mb-4">All Offices</h2>
        {officesQuery.data ? (
          <OfficesTable
            offices={officesQuery.data.offices}
            onDelete={(id, name) => setDeleteTarget({ id, name })}
          />
        ) : officesQuery.isLoading ? (
          <div className="text-gray-400 text-center py-12">Loading offices...</div>
        ) : (
          <div className="text-red-500 text-center py-12">Failed to load offices</div>
        )}
      </main>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <DeleteConfirmModal
          officeName={deleteTarget.name}
          isDeleting={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
