import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePortalAuth } from "../hooks/use-portal-auth";
import PortalHeader from "../components/portal-header";
import { Redirect } from "wouter";
import {
  Building2,
  Server,
  AlertTriangle,
  CreditCard,
  ChevronDown,
  ChevronRight,
  Clock,
  Activity,
  Users,
  Monitor,
} from "lucide-react";

type OverviewData = {
  offices: {
    total: number;
    active: number;
    subscriptions: { trialing: number; active: number; pastDue: number };
  };
  hosts: { totalActive: number; recentCheckin: number; stale: number };
  feedback: { total: number };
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
    createdAt: string;
  };
  hosts: Array<HostInfo & { deactivatedAt: string | null }>;
  admins: Array<{ userId: string; role: string; email: string; firstName: string | null; lastName: string | null }>;
  auditEvents: Array<{ id: string; eventType: string; metadata: any; createdAt: string }>;
};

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
    ACTIVE: "bg-green-100 text-green-700",
    DISABLED: "bg-gray-100 text-gray-500",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${colors[status] || "bg-gray-100 text-gray-600"}`}>
      {status}
    </span>
  );
}

function OverviewCards({ data }: { data: OverviewData }) {
  const cards = [
    { label: "Total Offices", value: data.offices.total, icon: Building2, color: "text-blue-600" },
    { label: "Active Hosts", value: data.hosts.totalActive, sub: `${data.hosts.stale} stale`, icon: Server, color: "text-green-600" },
    { label: "Recent Check-ins", value: data.hosts.recentCheckin, sub: "last 7 days", icon: Activity, color: "text-indigo-600" },
    {
      label: "Subscriptions",
      value: data.offices.subscriptions.active,
      sub: `${data.offices.subscriptions.trialing} trial, ${data.offices.subscriptions.pastDue} past due`,
      icon: CreditCard,
      color: data.offices.subscriptions.pastDue > 0 ? "text-red-600" : "text-green-600",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      {cards.map((card) => (
        <div key={card.label} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <card.icon className={`h-5 w-5 ${card.color}`} />
            <span className="text-sm text-gray-500">{card.label}</span>
          </div>
          <div className="text-2xl font-bold text-gray-900">{card.value}</div>
          {card.sub && <div className="text-xs text-gray-400 mt-1">{card.sub}</div>}
        </div>
      ))}
    </div>
  );
}

function OfficeDetailPanel({ officeId }: { officeId: string }) {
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
    </div>
  );
}

function OfficesTable({ offices }: { offices: OfficeRow[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200">
            <th className="text-left px-4 py-3 font-medium text-gray-500 w-8"></th>
            <th className="text-left px-4 py-3 font-medium text-gray-500">Office</th>
            <th className="text-left px-4 py-3 font-medium text-gray-500">Subscription</th>
            <th className="text-left px-4 py-3 font-medium text-gray-500">Version</th>
            <th className="text-left px-4 py-3 font-medium text-gray-500">Last Check-in</th>
            <th className="text-right px-4 py-3 font-medium text-gray-500">Jobs</th>
            <th className="text-right px-4 py-3 font-medium text-gray-500">Users</th>
            <th className="text-left px-4 py-3 font-medium text-gray-500">Platform</th>
          </tr>
        </thead>
        <tbody>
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
                    className="flex items-center cursor-pointer hover:bg-gray-50 transition-colors"
                    onClick={() => setExpandedId(isExpanded ? null : o.id)}
                  >
                    <div className="px-4 py-3 w-8">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-gray-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-gray-400" />
                      )}
                    </div>
                    <div className="px-4 py-3 flex-1 min-w-0">
                      <div className="font-medium text-gray-900 truncate">{o.name}</div>
                      <div className="text-xs text-gray-400">{o.adminCount} admin{o.adminCount !== 1 ? "s" : ""}</div>
                    </div>
                    <div className="px-4 py-3 w-28">
                      <StatusBadge status={o.subscriptionStatus} />
                    </div>
                    <div className="px-4 py-3 w-24 font-mono text-xs text-gray-600">
                      {o.host?.appVersion || <span className="text-gray-300">—</span>}
                    </div>
                    <div className="px-4 py-3 w-32">
                      {o.host ? (
                        <span className={`text-xs ${isStale ? "text-red-500" : "text-gray-600"}`}>
                          {isStale && <AlertTriangle className="h-3 w-3 inline mr-1" />}
                          {relativeTime(o.host.lastCheckinAt)}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-300">No host</span>
                      )}
                    </div>
                    <div className="px-4 py-3 w-20 text-right text-xs text-gray-600">
                      {o.host?.activeJobs != null ? (
                        <span>{o.host.activeJobs} <span className="text-gray-400">/ {o.host.archivedJobs ?? 0}</span></span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </div>
                    <div className="px-4 py-3 w-16 text-right text-xs text-gray-600">
                      {o.host?.totalUsers ?? <span className="text-gray-300">—</span>}
                    </div>
                    <div className="px-4 py-3 w-20 text-xs text-gray-500">
                      {o.host?.platform === "darwin" ? "macOS" : o.host?.platform === "win32" ? "Windows" : o.host?.platform || "—"}
                    </div>
                  </div>
                  {isExpanded && <OfficeDetailPanel officeId={o.id} />}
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

export default function PortalSuperAdmin() {
  const { user, isLoading: authLoading } = usePortalAuth();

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
          <OfficesTable offices={officesQuery.data.offices} />
        ) : officesQuery.isLoading ? (
          <div className="text-gray-400 text-center py-12">Loading offices...</div>
        ) : (
          <div className="text-red-500 text-center py-12">Failed to load offices</div>
        )}
      </main>
    </div>
  );
}
