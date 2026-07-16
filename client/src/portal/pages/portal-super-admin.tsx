import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getCsrfHeader } from "@/lib/queryClient";
import { usePortalAuth } from "../hooks/use-portal-auth";
import { useToast } from "@/hooks/use-toast";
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
  BarChart3,
  CalendarPlus,
  Tablet,
} from "lucide-react";
import { LineChart, Line, BarChart, Bar, Cell, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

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
  tabletCount: number | null;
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
  overProvisioned: boolean;
  host: HostInfo | null;
};

type SlotOptimizationData = {
  summary: {
    totalOfficesFlagged: number;
    totalMonthlySavingsCents: number;
  };
  offices: Array<{
    officeId: string;
    officeName: string;
    clientSlots: number;
    tabletSlots: number;
    recommendedClientSlots: number;
    recommendedTabletSlots: number;
    maxPeakClients: number;
    maxPeakTablets: number;
    daysWithData: number;
    monthlySavingsCents: number;
  }>;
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

// --- Slot Optimization Card ---

function SlotOptimizationCard() {
  const [expanded, setExpanded] = useState(false);

  const { data } = useQuery<SlotOptimizationData>({
    queryKey: ["/portal/api/super-admin/slot-optimization"],
    queryFn: async () => {
      const res = await fetch("/portal/api/super-admin/slot-optimization", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    refetchInterval: 60000,
  });

  if (!data || data.summary.totalOfficesFlagged === 0) return null;

  const { summary, offices } = data;

  return (
    <div className="bg-white rounded-xl border border-amber-200 shadow-sm mb-8">
      <div
        className="flex items-center justify-between p-5 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-500" />
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Slot Optimization</h3>
            <p className="text-xs text-gray-500">
              {summary.totalOfficesFlagged} office{summary.totalOfficesFlagged !== 1 ? "s" : ""} paying for more slots than used (60-day analysis)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-amber-600">
            ${(summary.totalMonthlySavingsCents / 100).toFixed(0)}/mo potential savings
          </span>
          {expanded ? (
            <ChevronDown className="h-4 w-4 text-gray-400" />
          ) : (
            <ChevronRight className="h-4 w-4 text-gray-400" />
          )}
        </div>
      </div>
      {expanded && (
        <div className="border-t border-amber-100 p-5 pt-3">
          <div className="space-y-2">
            {offices.map((o) => (
              <div key={o.officeId} className="flex items-center justify-between text-xs bg-amber-50 rounded-lg px-3 py-2">
                <span className="font-medium text-gray-900">{o.officeName}</span>
                <div className="flex items-center gap-4">
                  <span className="text-gray-500">
                    Current: {o.clientSlots}C {o.tabletSlots > 0 ? `${o.tabletSlots}T` : ""}
                    {" → "}
                    Suggested: {o.recommendedClientSlots}C {o.recommendedTabletSlots > 0 ? `${o.recommendedTabletSlots}T` : ""}
                  </span>
                  <span className="text-gray-400" title={`Peak over 60 days: ${o.maxPeakClients} clients, ${o.maxPeakTablets} tablets (${o.daysWithData} days of data)`}>
                    Peak: {o.maxPeakClients}C {o.maxPeakTablets}T
                  </span>
                  <span className="font-medium text-amber-600">
                    −${(o.monthlySavingsCents / 100).toFixed(0)}/mo
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// --- Office Detail Panel ---

function OfficeDetailPanel({ officeId, onDelete }: { officeId: string; onDelete: (id: string, name: string) => void }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useQuery<OfficeDetail>({
    queryKey: ["/portal/api/super-admin/offices", officeId],
    queryFn: async () => {
      const res = await fetch(`/portal/api/super-admin/offices/${officeId}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
  });

  const [extendOpen, setExtendOpen] = useState(false);
  const [extendDays, setExtendDays] = useState(7);
  const [extending, setExtending] = useState(false);

  async function handleExtendTrial() {
    if (!data) return;
    const days = Math.max(1, Math.min(30, Math.floor(extendDays)));
    setExtending(true);
    try {
      const res = await fetch(`/portal/api/super-admin/offices/${officeId}/extend-trial`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getCsrfHeader(document.cookie) },
        body: JSON.stringify({ days }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: "Failed to extend trial", description: body.error || "Unknown error", variant: "destructive" });
        return;
      }
      toast({
        title: "Trial extended",
        description: `${body.officeName}: new trial end ${new Date(body.newTrialEndsAt).toLocaleDateString()}`,
      });
      setExtendOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["/portal/api/super-admin/offices", officeId] });
      await queryClient.invalidateQueries({ queryKey: ["/portal/api/super-admin/offices"] });
    } finally {
      setExtending(false);
    }
  }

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
        </div>
      </div>

      {/* Activity (30 days) */}
      <div>
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Activity (30 days)</h4>
        <OfficeUsageChart officeId={officeId} />
      </div>

      {/* Host History */}
      <div>
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Host History</h4>
        <div className="space-y-1 max-h-32 overflow-y-auto">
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

      {/* Admin actions */}
      <div className="pt-3 border-t border-gray-200 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setExtendOpen((v) => !v)}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
        >
          <CalendarPlus className="h-3.5 w-3.5" />
          Extend Trial
        </button>
        <button
          type="button"
          onClick={() => onDelete(data.office.id, data.office.name)}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete Office
        </button>
      </div>

      {extendOpen && (
        <div className="flex flex-wrap items-center gap-2 bg-indigo-50 border border-indigo-200 rounded-lg p-3">
          <label className="text-xs text-indigo-900">Days to add:</label>
          <input
            type="number"
            min={1}
            max={30}
            value={extendDays}
            onChange={(e) => setExtendDays(Number(e.target.value) || 0)}
            className="w-16 px-2 py-1 text-xs border border-indigo-300 rounded bg-white"
          />
          <span className="text-xs text-indigo-700">
            Current end: {data.office.trialEndsAt ? new Date(data.office.trialEndsAt).toLocaleDateString() : "—"}
          </span>
          <button
            type="button"
            onClick={handleExtendTrial}
            disabled={extending || extendDays < 1 || extendDays > 30}
            className="ml-auto px-3 py-1 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded"
          >
            {extending ? "Extending..." : "Confirm"}
          </button>
          <button
            type="button"
            onClick={() => setExtendOpen(false)}
            disabled={extending}
            className="px-3 py-1 text-xs font-medium text-indigo-700 border border-indigo-300 rounded"
          >
            Cancel
          </button>
        </div>
      )}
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

// --- Feature name formatting ---
const FEATURE_LABELS: Record<string, string> = {
  // Tab navigation (page views)
  tab_worklist: "Tab: Worklist",
  tab_important: "Tab: Important",
  tab_past_jobs: "Tab: Past Jobs",
  tab_overdue: "Tab: Overdue",
  tab_analytics: "Tab: Analytics",
  tab_team: "Tab: Team",
  // Job actions
  job_created: "Job Created",
  job_updated: "Job Updated",
  job_status_changed: "Job Status Changed",
  job_archived: "Job Archived",
  job_deleted: "Job Deleted",
  job_bulk_update: "Job Bulk Update",
  job_restored: "Job Restored",
  job_linked: "Jobs Linked",
  job_unlinked: "Job Unlinked",
  // Job detail panel
  job_detail_viewed: "Detail: Opened",
  job_detail_tab_overview: "Detail: Overview Tab",
  job_detail_tab_comments: "Detail: Comments Tab",
  job_detail_tab_related: "Detail: Related Tab",
  // Comments
  comment_added: "Comment Added",
  comment_edited: "Comment Edited",
  comment_deleted: "Comment Deleted",
  // Custom columns
  custom_column_edited: "Custom Column Edited",
  // Search & Import
  search_performed: "Search Performed",
  csv_import_completed: "CSV Import Completed",
  // Auth
  user_login: "User Login",
  user_logout: "User Logout",
  // Job flagging
  job_flagged: "Job Flagged",
  job_unflagged: "Job Unflagged",
  // Settings
  settings_changed: "Settings Changed",
  // Notification rules
  notification_rule_created: "Rule Created",
  notification_rule_updated: "Rule Updated",
  notification_rule_deleted: "Rule Deleted",
  // Tablet (lab board) — tagged via source="tablet" on raw events too,
  // but they show up alongside desktop events in Feature Usage so we
  // give them friendly labels here.
  tablet_view_changed: "Tablet: View Changed",
  tablet_status_changed: "Tablet: Status Changed",
  // Order-sheet automation (PDF watcher → parsed job)
  order_sheet_ingested: "Order Sheet: Ingested",
  order_sheet_review_completed: "Order Sheet: Review Completed",
  order_sheet_learning_reset: "Order Sheet: Learning Reset",
  order_sheet_auto_print_triggered: "Order Sheet: Auto-Printed",
  // User-uploaded job attachments (insurance cards, Rx scans, etc.)
  attachment_uploaded: "Attachment Uploaded",
  attachment_deleted: "Attachment Deleted",
};

function featureLabel(key: string): string {
  return FEATURE_LABELS[key] || key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// --- Job Volume Section ---

type JobVolumeData = {
  daily: Array<{ date: string; total: number }>;
  totalJobs: number;
  byOffice: Array<{ officeId: string; officeName: string; total: number }>;
};

type DateRange = ReturnType<typeof useDateRange>;

function useDateRange(initial: number = 30) {
  const [preset, setPreset] = useState<string>(String(initial));
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const isCustom = preset === "custom";
  const days = isCustom ? 0 : Number(preset);

  const queryParam = isCustom && startDate && endDate
    ? `&startDate=${startDate}&endDate=${endDate}`
    : `&days=${days}`;

  const rangeLabel = isCustom && startDate && endDate
    ? `${startDate} to ${endDate}`
    : `${days} day${days !== 1 ? "s" : ""}`;

  return { preset, setPreset, startDate, setStartDate, endDate, setEndDate, isCustom, days, queryParam, rangeLabel };
}

function TimeRangeSelector({ preset, onPresetChange, startDate, endDate, onStartDateChange, onEndDateChange }: {
  preset: string;
  onPresetChange: (v: string) => void;
  startDate: string;
  endDate: string;
  onStartDateChange: (v: string) => void;
  onEndDateChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <select
        value={preset}
        onChange={(e) => onPresetChange(e.target.value)}
        className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-white text-gray-600"
      >
        <option value="1">1 day</option>
        <option value="7">7 days</option>
        <option value="14">14 days</option>
        <option value="30">30 days</option>
        <option value="90">90 days</option>
        <option value="custom">Custom range</option>
      </select>
      {preset === "custom" && (
        <>
          <input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-white text-gray-600"
          />
          <span className="text-xs text-gray-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-white text-gray-600"
          />
        </>
      )}
    </div>
  );
}

function JobVolumeSection({ range, officeId }: { range: DateRange; officeId: string }) {
  const officeParam = officeId !== "all" ? `&officeId=${officeId}` : "";

  const { data } = useQuery<JobVolumeData>({
    queryKey: ["/portal/api/super-admin/usage/job-volume", range.queryParam, officeId],
    queryFn: async () => {
      const res = await fetch(`/portal/api/super-admin/usage/job-volume?${range.queryParam.slice(1)}${officeParam}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    refetchInterval: 60000,
    enabled: !range.isCustom || (!!range.startDate && !!range.endDate),
  });

  const daily = data?.daily ?? [];
  const totalJobs = data?.totalJobs ?? 0;
  const byOffice = data?.byOffice ?? [];

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
        <TrendingUp className="h-5 w-5 text-emerald-500" />
        Job Volume
      </h2>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Total jobs metric */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
          <div className="text-3xl font-bold text-gray-900 tabular-nums">{totalJobs}</div>
          <div className="text-xs text-gray-500 mt-1">Jobs created in {range.rangeLabel}</div>
        </div>

        {/* Daily trend chart */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm lg:col-span-2">
          <h3 className="text-sm font-medium text-gray-500 mb-3">Daily Jobs Created</h3>
          {daily.length > 0 ? (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(d) => d.slice(5)} />
                <YAxis tick={{ fontSize: 10 }} width={30} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }} />
                <Bar dataKey="total" name="Jobs" fill="#10b981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[160px] flex items-center justify-center text-sm text-gray-400">
              No job data yet
            </div>
          )}
        </div>
      </div>

      {/* Per-office breakdown (only when viewing All Offices) */}
      {officeId === "all" && byOffice.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
          <h3 className="text-sm font-medium text-gray-500 mb-3">Jobs by Office</h3>
          <div className="space-y-2">
            {byOffice.map((o) => (
              <div key={o.officeId} className="flex items-center justify-between text-sm">
                <span className="text-gray-700">{o.officeName}</span>
                <div className="flex items-center gap-3">
                  <div className="w-32 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${Math.min(100, totalJobs > 0 ? (o.total / totalJobs) * 100 : 0)}%` }}
                    />
                  </div>
                  <span className="text-gray-900 font-medium tabular-nums w-10 text-right">{o.total}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// --- Usage Section ---

type TrendPoint = { date: string; totalActions: number; activeUsers: number; sessions: number };
type FeatureEntry = { feature: string; count: number };

type FeatureTrendData = { feature: string; daily: Array<{ date: string; count: number }>; totalCount: number; avgDaily: number };

function UsageSection({ range, officeId }: { range: DateRange; officeId: string }) {
  const [selectedFeature, setSelectedFeature] = useState<string | null>(null);

  const officeParam = officeId !== "all" ? `&officeId=${officeId}` : "";
  const enabled = !range.isCustom || (!!range.startDate && !!range.endDate);

  const trendsQuery = useQuery<{ trends: TrendPoint[] }>({
    queryKey: ["/portal/api/super-admin/usage/trends", range.queryParam, officeId],
    queryFn: async () => {
      const res = await fetch(`/portal/api/super-admin/usage/trends?${range.queryParam.slice(1)}${officeParam}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    refetchInterval: 60000,
    enabled,
  });

  const featuresQuery = useQuery<{ features: FeatureEntry[] }>({
    queryKey: ["/portal/api/super-admin/usage/features", range.queryParam, officeId],
    queryFn: async () => {
      const res = await fetch(`/portal/api/super-admin/usage/features?${range.queryParam.slice(1)}${officeParam}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    refetchInterval: 60000,
    enabled,
  });

  const featureTrendQuery = useQuery<FeatureTrendData>({
    queryKey: ["/portal/api/super-admin/usage/feature-trend", selectedFeature, range.queryParam, officeId],
    queryFn: async () => {
      const res = await fetch(`/portal/api/super-admin/usage/feature-trend?feature=${selectedFeature}${range.queryParam}${officeParam}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    enabled: !!selectedFeature && enabled,
  });

  const trends = trendsQuery.data?.trends ?? [];
  // Merge API data with all known features so 0-count ones still appear
  const rawFeatures = featuresQuery.data?.features ?? [];
  const features = (() => {
    const countMap = new Map(rawFeatures.map((f) => [f.feature, f.count]));
    const allKeys = Object.keys(FEATURE_LABELS);
    // Add any API keys not in FEATURE_LABELS (future-proofing)
    for (const f of rawFeatures) {
      if (!allKeys.includes(f.feature)) allKeys.push(f.feature);
    }
    return allKeys
      .map((key) => ({ feature: key, count: countMap.get(key) || 0 }))
      .sort((a, b) => b.count - a.count);
  })();
  const hasData = trends.length > 0 || rawFeatures.length > 0;
  const featureChartHeight = Math.max(200, features.length * 22);
  const totalEventCount = features.reduce((sum, f) => sum + f.count, 0);

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
        <BarChart3 className="h-5 w-5 text-indigo-500" />
        Usage Analytics
      </h2>

      {!hasData ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 text-sm">
          No usage data yet. Analytics will appear after desktop hosts check in.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Activity Trends — full width */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <h3 className="text-sm font-medium text-gray-500 mb-4">Activity Trends</h3>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(d) => d.slice(5)} />
                <YAxis tick={{ fontSize: 10 }} width={35} />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }}
                  labelFormatter={(d) => d}
                />
                <Line type="monotone" dataKey="totalActions" name="Actions" stroke="#6366f1" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="activeUsers" name="Users" stroke="#10b981" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="sessions" name="Sessions" stroke="#f59e0b" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Feature Usage — full width, dynamic height, ALL features, clickable */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-gray-500">Feature Usage</h3>
              <div className="flex items-center gap-3">
                {selectedFeature && (
                  <button
                    type="button"
                    onClick={() => setSelectedFeature(null)}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    Clear selection
                  </button>
                )}
                <span className="text-xs text-gray-400">
                  {features.length} features &middot; {totalEventCount.toLocaleString()} total events
                </span>
              </div>
            </div>
            <p className="text-xs text-gray-400 mb-3">Click a feature to see its daily trend below.</p>
            <ResponsiveContainer width="100%" height={featureChartHeight}>
              <BarChart
                data={features.map((f) => ({ ...f, label: featureLabel(f.feature) }))}
                layout="vertical"
                onClick={(state) => {
                  if (state?.activePayload?.[0]?.payload?.feature) {
                    const clicked = state.activePayload[0].payload.feature;
                    setSelectedFeature(clicked === selectedFeature ? null : clicked);
                  }
                }}
                style={{ cursor: "pointer" }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="label" tick={{ fontSize: 10 }} width={120} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }} />
                <Bar dataKey="count" name="Count" radius={[0, 4, 4, 0]}>
                  {features.map((f) => (
                    <Cell
                      key={f.feature}
                      fill={f.feature === selectedFeature ? "#4338ca" : "#6366f1"}
                      fillOpacity={selectedFeature && f.feature !== selectedFeature ? 0.4 : 1}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Selected feature daily trend */}
          {selectedFeature && (
            <div className="bg-white rounded-xl border-2 border-indigo-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-gray-900 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 inline-block" />
                  {featureLabel(selectedFeature)} — Daily Trend
                </h3>
                {featureTrendQuery.data && (
                  <div className="flex items-center gap-4 text-xs text-gray-500">
                    <span>Total: <strong className="text-gray-900">{featureTrendQuery.data.totalCount.toLocaleString()}</strong></span>
                    <span>Avg/day: <strong className="text-gray-900">{featureTrendQuery.data.avgDaily}</strong></span>
                  </div>
                )}
              </div>
              {featureTrendQuery.isLoading ? (
                <div className="h-[180px] flex items-center justify-center text-sm text-gray-400">Loading trend data...</div>
              ) : featureTrendQuery.data?.daily?.length ? (
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={featureTrendQuery.data.daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(d) => d.slice(5)} />
                    <YAxis tick={{ fontSize: 10 }} width={35} allowDecimals={false} />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }} labelFormatter={(d) => d} />
                    <Bar dataKey="count" name={featureLabel(selectedFeature)} fill="#4338ca" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[180px] flex items-center justify-center text-sm text-gray-400">No data for this feature in the selected range.</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// --- Activity by source (tablet vs desktop) ---

type ActivityBySourceData = {
  daily: Array<{ date: string; app: number; tablet: number; total: number }>;
  totals: { app: number; tablet: number; total: number };
};

function ActivityBySourceSection({ range, officeId }: { range: DateRange; officeId: string }) {
  const officeParam = officeId !== "all" ? `&officeId=${officeId}` : "";
  const enabled = !range.isCustom || (!!range.startDate && !!range.endDate);

  const { data } = useQuery<ActivityBySourceData>({
    queryKey: ["/portal/api/super-admin/usage/activity-by-source", range.queryParam, officeId],
    queryFn: async () => {
      const res = await fetch(`/portal/api/super-admin/usage/activity-by-source?${range.queryParam.slice(1)}${officeParam}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    refetchInterval: 60000,
    enabled,
  });

  const daily = data?.daily ?? [];
  const totals = data?.totals ?? { app: 0, tablet: 0, total: 0 };
  const tabletPct = totals.total > 0 ? Math.round((totals.tablet / totals.total) * 100) : 0;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
        <Tablet className="h-5 w-5 text-violet-500" />
        Tablet vs Desktop Activity
      </h2>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Totals tile */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-3">
          <div>
            <div className="text-3xl font-bold text-gray-900 tabular-nums">{tabletPct}%</div>
            <div className="text-xs text-gray-500 mt-1">of activity from the lab tablet</div>
          </div>
          <div className="text-xs text-gray-500 space-y-1 pt-3 border-t border-gray-100">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-violet-500 inline-block" />
                Tablet
              </span>
              <span className="tabular-nums text-gray-900 font-medium">{totals.tablet.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" />
                Desktop
              </span>
              <span className="tabular-nums text-gray-900 font-medium">{totals.app.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Stacked daily chart */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm lg:col-span-2">
          <h3 className="text-sm font-medium text-gray-500 mb-3">Daily events by source</h3>
          {daily.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(d) => d.slice(5)} />
                <YAxis tick={{ fontSize: 10 }} width={35} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }} />
                <Legend wrapperStyle={{ fontSize: 11 }} iconSize={10} />
                <Bar dataKey="app" stackId="src" name="Desktop" fill="#6366f1" radius={[0, 0, 0, 0]} />
                <Bar dataKey="tablet" stackId="src" name="Tablet" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[200px] flex items-center justify-center text-sm text-gray-400">
              No tablet or desktop activity in this range yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- Per-office usage chart for detail panel ---

function OfficeUsageChart({ officeId }: { officeId: string }) {
  const { data, isLoading } = useQuery<{ activity: Array<{ date: string; totalActions: number; activeUsers: number }> }>({
    queryKey: ["/portal/api/super-admin/offices", officeId, "usage"],
    queryFn: async () => {
      const res = await fetch(`/portal/api/super-admin/offices/${officeId}/usage?days=30`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
  });

  if (isLoading) return <div className="text-xs text-gray-400">Loading activity...</div>;
  if (!data?.activity?.length) return <div className="text-xs text-gray-400">No activity data yet</div>;

  return (
    <ResponsiveContainer width="100%" height={120}>
      <AreaChart data={data.activity}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis dataKey="date" tick={{ fontSize: 9 }} tickFormatter={(d) => d.slice(5)} />
        <YAxis tick={{ fontSize: 9 }} width={25} />
        <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8, border: "1px solid #e5e7eb" }} />
        <Area type="monotone" dataKey="totalActions" name="Actions" stroke="#6366f1" fill="#6366f1" fillOpacity={0.1} strokeWidth={1.5} />
        <Area type="monotone" dataKey="activeUsers" name="Users" stroke="#10b981" fill="#10b981" fillOpacity={0.1} strokeWidth={1.5} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function OfficesTable({ offices, onDelete }: { offices: OfficeRow[]; onDelete: (id: string, name: string) => void }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
      <div className="w-full text-sm">
        {/* Header */}
        <div
          className="grid bg-gray-50 border-b border-gray-200"
          style={{ gridTemplateColumns: "2rem 3fr 2fr 1fr 1fr 1.5fr 1fr 1fr 1.5fr" }}
        >
          <div className="px-2 py-2.5" />
          <div className="px-2 py-2.5 font-medium text-gray-500 text-xs">Office</div>
          <div className="px-2 py-2.5 font-medium text-gray-500 text-xs">Status</div>
          <div className="px-2 py-2.5 font-medium text-gray-500 text-xs text-right">Plan</div>
          <div className="px-2 py-2.5 font-medium text-gray-500 text-xs">Version</div>
          <div className="px-2 py-2.5 font-medium text-gray-500 text-xs">Check-in</div>
          <div className="px-2 py-2.5 font-medium text-gray-500 text-xs text-right">Jobs</div>
          <div className="px-2 py-2.5 font-medium text-gray-500 text-xs text-right">Arch.</div>
          <div className="px-2 py-2.5 font-medium text-gray-500 text-xs text-right">Conn.</div>
        </div>

        {/* Rows */}
        <div className="divide-y divide-gray-100">
          {offices.map((o) => {
            const isExpanded = expandedId === o.id;
            const checkinAge = o.host?.lastCheckinAt
              ? Date.now() - new Date(o.host.lastCheckinAt).getTime()
              : Infinity;
            const isStale = checkinAge > 7 * 24 * 60 * 60 * 1000;

            const clientConn = o.host?.clientCount ?? 0;
            const tabletConn = o.host?.tabletCount ?? 0;
            const totalUsers = o.host?.totalUsers ?? 0;

            return (
              <div key={o.id}>
                <div
                  className="grid cursor-pointer hover:bg-gray-50 transition-colors"
                  style={{ gridTemplateColumns: "2rem 3fr 2fr 1fr 1fr 1.5fr 1fr 1fr 1.5fr" }}
                  onClick={() => setExpandedId(isExpanded ? null : o.id)}
                >
                  <div className="px-2 py-2.5 flex items-center">
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 text-gray-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-gray-400" />
                    )}
                  </div>
                  <div className="px-2 py-2.5 min-w-0">
                    <div className="font-medium text-gray-900 text-xs truncate">{o.name}</div>
                    <div className="text-[11px] text-gray-400">{o.adminCount} admin{o.adminCount !== 1 ? "s" : ""}</div>
                  </div>
                  <div className="px-2 py-2.5 flex items-center gap-1.5">
                    <StatusBadge status={o.subscriptionStatus} />
                    {o.subscriptionStatus === "trialing" && o.trialEndsAt && (() => {
                      const daysLeft = Math.ceil((new Date(o.trialEndsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                      return (
                        <span className={`text-[10px] font-medium ${daysLeft <= 2 ? "text-red-500" : "text-blue-500"}`}>
                          {daysLeft > 0 ? `${daysLeft}d` : "exp"}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="px-2 py-2.5 flex items-center justify-end text-xs text-gray-600">
                    <span title={`$${(o.monthlyPriceCents / 100).toFixed(0)}/mo`}>
                      {o.clientSlots}C{o.tabletSlots > 0 ? ` ${o.tabletSlots}T` : ""}
                    </span>
                    {o.overProvisioned && (
                      <span title="Over-provisioned — could reduce slots">
                        <AlertTriangle className="h-3 w-3 ml-1 text-amber-500 shrink-0" />
                      </span>
                    )}
                  </div>
                  <div className="px-2 py-2.5 flex items-center font-mono text-[11px] text-gray-600">
                    {o.host?.appVersion || <span className="text-gray-300">&mdash;</span>}
                  </div>
                  <div className="px-2 py-2.5 flex items-center">
                    {o.host ? (
                      <span className={`text-xs ${isStale ? "text-red-500" : "text-gray-600"}`}>
                        {isStale && <AlertTriangle className="h-3 w-3 inline mr-1" />}
                        {relativeTime(o.host.lastCheckinAt)}
                      </span>
                    ) : (
                      <span className="text-xs text-gray-300">No host</span>
                    )}
                  </div>
                  <div className="px-2 py-2.5 flex items-center justify-end text-xs text-gray-600">
                    {o.host?.activeJobs != null ? (
                      <span className="font-medium">{o.host.activeJobs}</span>
                    ) : (
                      <span className="text-gray-300">&mdash;</span>
                    )}
                  </div>
                  <div className="px-2 py-2.5 flex items-center justify-end text-xs text-gray-400">
                    {o.host?.archivedJobs != null ? (
                      <span>{o.host.archivedJobs}</span>
                    ) : (
                      <span className="text-gray-300">&mdash;</span>
                    )}
                  </div>
                  <div className="px-2 py-2.5 flex items-center justify-end text-xs text-gray-600">
                    {o.host ? (
                      <span title={`${totalUsers} registered users, ${clientConn} clients online, ${tabletConn} tablets online`}>
                        {[
                          clientConn > 0 ? `${clientConn}C` : null,
                          tabletConn > 0 ? `${tabletConn}T` : null,
                        ].filter(Boolean).join(" ") || "0"}
                        {totalUsers > 0 && <span className="text-gray-400">{` · ${totalUsers}u`}</span>}
                      </span>
                    ) : (
                      <span className="text-gray-300">&mdash;</span>
                    )}
                  </div>
                </div>
                {isExpanded && <OfficeDetailPanel officeId={o.id} onDelete={onDelete} />}
              </div>
            );
          })}
        </div>
      </div>
      {offices.length === 0 && (
        <div className="text-center py-12 text-gray-400">No offices yet</div>
      )}
    </div>
  );
}

// --- Main Page ---

type AdminTab = "overview" | "analytics" | "offices";

export default function PortalSuperAdmin() {
  const { user, isLoading: authLoading } = usePortalAuth();
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  // Page-level filters — drive every section on the Analytics tab so users
  // pick a date range / office once instead of repeating themselves per chart.
  const analyticsRange = useDateRange(30);
  const [analyticsOfficeId, setAnalyticsOfficeId] = useState("all");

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
        headers: getCsrfHeader(document.cookie),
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

  const tabs: { id: AdminTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "analytics", label: "Analytics" },
    { id: "offices", label: "Offices" },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <PortalHeader />
      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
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

        {/* Tab bar */}
        <div className="border-b border-gray-200 mb-6">
          <nav className="flex gap-6" aria-label="Admin sections">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Overview tab */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {overviewQuery.data && <OverviewCards data={overviewQuery.data} />}
            <SlotOptimizationCard />
          </div>
        )}

        {/* Analytics tab */}
        {activeTab === "analytics" && (
          <div className="space-y-8">
            {/* Single filter bar — applies to every section below. Lives at
                the top of the tab (not the page) because Overview and Offices
                tabs don't take date/office filters today. */}
            <div className="bg-white rounded-xl border border-gray-200 px-4 py-3 shadow-sm flex items-center justify-between gap-4 flex-wrap">
              <div className="text-xs text-gray-500">
                Showing data for <span className="font-medium text-gray-700">{analyticsRange.rangeLabel}</span>
                {" · "}
                <span className="font-medium text-gray-700">
                  {analyticsOfficeId === "all"
                    ? "all offices"
                    : (officesQuery.data?.offices ?? []).find((o) => o.id === analyticsOfficeId)?.name ?? "office"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={analyticsOfficeId}
                  onChange={(e) => setAnalyticsOfficeId(e.target.value)}
                  className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-white text-gray-600 max-w-[220px] truncate"
                >
                  <option value="all">All Offices</option>
                  {(officesQuery.data?.offices ?? []).map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
                <TimeRangeSelector
                  preset={analyticsRange.preset}
                  onPresetChange={analyticsRange.setPreset}
                  startDate={analyticsRange.startDate}
                  endDate={analyticsRange.endDate}
                  onStartDateChange={analyticsRange.setStartDate}
                  onEndDateChange={analyticsRange.setEndDate}
                />
              </div>
            </div>

            <JobVolumeSection range={analyticsRange} officeId={analyticsOfficeId} />
            <UsageSection range={analyticsRange} officeId={analyticsOfficeId} />
            <ActivityBySourceSection range={analyticsRange} officeId={analyticsOfficeId} />
          </div>
        )}

        {/* Offices tab */}
        {activeTab === "offices" && (
          <div>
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
          </div>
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
