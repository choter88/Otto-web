// Mirrors: otto-job-tracker/tablet/src/views/BoardView.tsx + components/JobCard.tsx
import { useState, useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MessageSquare, Tablet, ArrowRight, Check } from "lucide-react";
import { getColorForBadge, getDefaultStatusColor, getDefaultJobTypeColor } from "@/lib/default-colors";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";
import type { DemoJob } from "../demo-types";

function toTitleCase(value: string) {
  return value.replace(/_/g, " ").split(" ").map((w) => w ? w.charAt(0).toUpperCase() + w.slice(1) : "").join(" ");
}

function formatAge(ms: number): string {
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

function JobCard({ job, onSelect, onAdvance, nextStatusLabel, isLast, isOverdue, commentCount }: {
  job: DemoJob;
  onSelect: () => void;
  onAdvance: () => void;
  nextStatusLabel: string | null;
  isLast: boolean;
  isOverdue: boolean;
  commentCount: number;
}) {
  const { officeSettings } = useDemoContext();
  const typeItem = officeSettings.customJobTypes.find((t) => t.id === job.jobType);
  const typeStyle = typeItem?.hsl ? getColorForBadge(typeItem.hsl) : (() => { const d = getDefaultJobTypeColor(job.jobType); return d ? getColorForBadge(d.hsl) : null; })();
  const destLabel = officeSettings.customOrderDestinations.find((d) => d.id === job.orderDestination)?.label || toTitleCase(job.orderDestination);
  const age = Date.now() - job.statusChangedAt;

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-3 cursor-pointer hover:shadow-md transition-shadow flex flex-col gap-2",
        isOverdue && "border-l-[3px] border-l-red-400",
      )}
      onClick={onSelect}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold truncate">
          {job.patientFirstName} {job.patientLastName}
        </span>
        <div className="flex gap-1 shrink-0">
          {isOverdue && (
            <Badge className="text-[10px] px-1.5 py-0 h-4 border-0 bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">OVERDUE</Badge>
          )}
          {job.isRedoJob && (
            <Badge className="text-[10px] px-1.5 py-0 h-4 border-0 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">REDO</Badge>
          )}
        </div>
      </div>

      {/* Meta */}
      <div className="flex items-center gap-2">
        {typeStyle && (
          <span
            className="text-[11px] px-2 py-0.5 rounded-full font-medium text-white"
            style={{ backgroundColor: typeStyle.text }}
          >
            {typeItem?.label || toTitleCase(job.jobType)}
          </span>
        )}
        <span className="text-xs text-muted-foreground truncate">{destLabel}</span>
      </div>

      {/* Footer */}
      <div className="flex items-center gap-2 mt-auto">
        <span className="text-xs text-muted-foreground">{formatAge(age)}</span>
        {commentCount > 0 && (
          <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
            <MessageSquare className="h-3 w-3" />{commentCount}
          </span>
        )}
        <span className="flex-1" />
        {(nextStatusLabel || isLast) && (
          <Button
            size="sm"
            className={cn("h-7 text-xs px-2.5", isLast && "bg-green-600 hover:bg-green-700")}
            onClick={(e) => { e.stopPropagation(); onAdvance(); }}
          >
            {isLast ? (
              <><Check className="h-3 w-3 mr-1" />Dispense</>
            ) : (
              <>{nextStatusLabel} <ArrowRight className="h-3 w-3 ml-1" /></>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

export default function DemoTabletView() {
  const { jobs, officeSettings, commentCounts, isJobOverdue, dispatch } = useDemoContext();
  const { customStatuses } = officeSettings;

  // Filter out completed and cancelled for the board
  const boardStatuses = useMemo(
    () => customStatuses.filter((s) => s.id !== "completed" && s.id !== "cancelled"),
    [customStatuses],
  );

  const [activeTab, setActiveTab] = useState(boardStatuses[0]?.id || "job_created");

  const tabJobs = useMemo(
    () => jobs.filter((j) => j.status === activeTab),
    [jobs, activeTab],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const j of jobs) {
      if (j.status !== "completed" && j.status !== "cancelled") {
        counts[j.status] = (counts[j.status] || 0) + 1;
      }
    }
    return counts;
  }, [jobs]);

  const getNextStatus = (currentStatusId: string) => {
    const idx = boardStatuses.findIndex((s) => s.id === currentStatusId);
    if (idx < 0) return null;
    // If last board status, the next would be "completed"
    if (idx === boardStatuses.length - 1) return { id: "completed", label: "Completed", isLast: true };
    return { ...boardStatuses[idx + 1], isLast: false };
  };

  return (
    <div className="space-y-6">
      {/* Explainer */}
      <div className="rounded-xl border-2 border-dashed border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/20 p-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center shrink-0">
            <Tablet className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <h3 className="font-semibold text-indigo-900 dark:text-indigo-200 mb-1">
              Tablet Lab Board <Badge variant="secondary" className="ml-2 text-[10px]">Beta</Badge>
            </h3>
            <p className="text-sm text-indigo-700 dark:text-indigo-300 leading-relaxed">
              This is a dedicated view designed for use on a tablet in the lab. Staff can see all
              active jobs organized by status, tap to view details, and advance jobs to the next
              stage with a single tap. No keyboard needed — optimized for touch.
            </p>
          </div>
        </div>
      </div>

      {/* Status tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {boardStatuses.map((status) => {
          const isActive = activeTab === status.id;
          const statusStyle = status.hsl ? getColorForBadge(status.hsl) : (() => { const d = getDefaultStatusColor(status.id); return d ? getColorForBadge(d.hsl) : { background: "hsl(220 14% 96%)", text: "hsl(220 9% 46%)" }; })();
          const count = statusCounts[status.id] || 0;

          return (
            <button
              key={status.id}
              type="button"
              onClick={() => setActiveTab(status.id)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors border",
                isActive
                  ? "text-white border-transparent shadow-sm"
                  : "bg-card border-border text-muted-foreground hover:bg-muted",
              )}
              style={isActive ? { backgroundColor: statusStyle.text } : undefined}
            >
              {status.label}
              <span className={cn(
                "text-xs px-1.5 py-0.5 rounded-full min-w-[20px] text-center",
                isActive ? "bg-white/20 text-white" : "bg-muted text-muted-foreground",
              )}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Card grid */}
      {tabJobs.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <p className="text-sm">No jobs in this status right now.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {tabJobs.map((job) => {
            const next = getNextStatus(job.status);
            return (
              <JobCard
                key={job.id}
                job={job}
                onSelect={() => dispatch({ type: "SET_SELECTED_JOB", jobId: job.id })}
                onAdvance={() => {
                  if (next) dispatch({ type: "UPDATE_JOB_STATUS", jobId: job.id, newStatus: next.id });
                }}
                nextStatusLabel={next && !next.isLast ? next.label : null}
                isLast={next?.isLast || false}
                isOverdue={isJobOverdue(job)}
                commentCount={commentCounts[job.id] || 0}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
