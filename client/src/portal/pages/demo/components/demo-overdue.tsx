// Mirrors: otto-job-tracker/client/src/components/overdue-jobs.tsx
import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CheckCircle2, AlertOctagon, AlertTriangle, Clock, Info } from "lucide-react";
import { getColorForBadge, getDefaultStatusColor, getDefaultDestinationColor } from "@/lib/default-colors";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";
import type { DemoJob } from "../demo-types";

function toTitleCase(value: string) {
  return value.replace(/_/g, " ").split(" ").map((w) => w ? w.charAt(0).toUpperCase() + w.slice(1) : "").join(" ");
}

type Severity = "critical" | "high" | "medium" | "low";

const SEVERITY_CONFIG: Record<Severity, { label: string; range: string; dot: string; text: string; bg: string; border: string }> = {
  critical: { label: "Critical", range: "7+ days over", dot: "bg-red-500", text: "text-red-600 dark:text-red-400", bg: "bg-red-50 dark:bg-red-950/30", border: "border-l-red-500" },
  high:     { label: "High",     range: "3–7 days over", dot: "bg-orange-500", text: "text-orange-600 dark:text-orange-400", bg: "bg-orange-50 dark:bg-orange-950/30", border: "border-l-orange-500" },
  medium:   { label: "Medium",   range: "1–3 days over", dot: "bg-yellow-500", text: "text-yellow-600 dark:text-yellow-400", bg: "bg-yellow-50 dark:bg-yellow-950/30", border: "border-l-yellow-500" },
  low:      { label: "Low",      range: "< 1 day over",  dot: "bg-blue-500", text: "text-blue-600 dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-950/30", border: "border-l-blue-500" },
};

function computeSeverity(daysOverdue: number): Severity {
  if (daysOverdue >= 7) return "critical";
  if (daysOverdue >= 3) return "high";
  if (daysOverdue >= 1) return "medium";
  return "low";
}

function getDaysOverdue(job: DemoJob, maxDays: number): number {
  const elapsed = (Date.now() - job.statusChangedAt) / 86_400_000;
  return Math.max(0, Math.floor(elapsed - maxDays));
}

export default function DemoOverdue() {
  const { overdueJobs, notificationRules, officeSettings, dispatch } = useDemoContext();
  const { customStatuses, customOrderDestinations } = officeSettings;

  const [priorityFilter, setPriorityFilter] = useState<Severity | "all">("all");

  const rulesMap = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of notificationRules) if (r.enabled) m[r.status] = r.maxDays;
    return m;
  }, [notificationRules]);

  const enriched = useMemo(() => {
    return overdueJobs.map((job) => {
      const maxDays = rulesMap[job.status] || 7;
      const daysOver = getDaysOverdue(job, maxDays);
      return { ...job, daysOverdue: daysOver, severity: computeSeverity(daysOver) };
    }).sort((a, b) => b.daysOverdue - a.daysOverdue);
  }, [overdueJobs, rulesMap]);

  const filtered = priorityFilter === "all" ? enriched : enriched.filter((j) => j.severity === priorityFilter);

  const counts = useMemo(() => {
    const c: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const j of enriched) c[j.severity]++;
    return c;
  }, [enriched]);

  if (overdueJobs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mb-4">
          <CheckCircle2 className="h-8 w-8 text-green-600 dark:text-green-400" />
        </div>
        <h3 className="text-lg font-semibold mb-1">All caught up!</h3>
        <p className="text-sm text-muted-foreground max-w-sm">
          No overdue jobs right now. Jobs will appear here when they exceed the thresholds set in your notification rules.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Severity stat cards */}
      <div className="grid grid-cols-4 gap-3">
        {(["critical", "high", "medium", "low"] as Severity[]).map((sev) => {
          const cfg = SEVERITY_CONFIG[sev];
          const active = priorityFilter === sev;
          return (
            <button
              key={sev}
              type="button"
              onClick={() => setPriorityFilter(active ? "all" : sev)}
              className={cn(
                "rounded-lg border-l-4 p-3 text-left transition-all",
                cfg.border, cfg.bg,
                active && "ring-2 ring-primary/30",
              )}
            >
              <div className={cn("text-2xl font-bold tabular-nums", cfg.text)}>{counts[sev]}</div>
              <div className="text-xs font-medium text-muted-foreground">{cfg.label}</div>
              <div className="text-[10px] text-muted-foreground">{cfg.range}</div>
            </button>
          );
        })}
      </div>

      {/* Rules summary */}
      {notificationRules.filter((r) => r.enabled).length > 0 && (
        <div className="flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <span>
            Active rules:{" "}
            {notificationRules.filter((r) => r.enabled).map((r) => {
              const label = customStatuses.find((s) => s.id === r.status)?.label || toTitleCase(r.status);
              return `${label} (${r.maxDays}d)`;
            }).join(", ")}
          </span>
        </div>
      )}

      {/* Table */}
      <div className="rounded-lg border border-border overflow-hidden">
        <Table className="text-[13px] [&_th]:h-10 [&_th]:px-3 [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-muted-foreground [&_td]:px-3 [&_td]:py-2.5">
          <TableHeader className="[&_th]:bg-muted/50">
            <TableRow>
              <TableHead className="w-8" />
              <TableHead>Patient</TableHead>
              <TableHead>Job Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Destination</TableHead>
              <TableHead className="text-right">Days Overdue</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((job) => {
              const cfg = SEVERITY_CONFIG[job.severity];
              const statusColor = (() => {
                const item = customStatuses.find((s) => s.id === job.status);
                if (item?.hsl) return getColorForBadge(item.hsl);
                const def = getDefaultStatusColor(job.status);
                if (def) return getColorForBadge(def.hsl);
                return { background: "hsl(220 14% 96%)", text: "hsl(220 9% 46%)" };
              })();

              return (
                <TableRow
                  key={job.id}
                  className="cursor-pointer hover:bg-muted/30 transition-colors"
                  onClick={() => dispatch({ type: "SET_SELECTED_JOB", jobId: job.id })}
                >
                  <TableCell>
                    <span className={cn("w-2.5 h-2.5 rounded-full inline-block", cfg.dot)} />
                  </TableCell>
                  <TableCell className="font-medium">{job.patientFirstName} {job.patientLastName}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="text-xs">{customStatuses.find((t) => t.id === job.jobType)?.label || toTitleCase(job.jobType)}</Badge>
                  </TableCell>
                  <TableCell>
                    <Select
                      value={job.status}
                      onValueChange={(s) => dispatch({ type: "UPDATE_JOB_STATUS", jobId: job.id, newStatus: s })}
                    >
                      <SelectTrigger className="w-auto border-none p-0 h-auto min-h-0 focus:ring-0 focus:ring-offset-0 shadow-none" onClick={(e) => e.stopPropagation()}>
                        <Badge className="border-0" style={{ backgroundColor: statusColor.background, color: statusColor.text }}>
                          {customStatuses.find((s) => s.id === job.status)?.label || toTitleCase(job.status)}
                        </Badge>
                      </SelectTrigger>
                      <SelectContent>
                        {customStatuses.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    {customOrderDestinations.find((d) => d.id === job.orderDestination)?.label || job.orderDestination}
                  </TableCell>
                  <TableCell className={cn("text-right font-semibold tabular-nums", cfg.text)}>
                    {job.daysOverdue}d
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
