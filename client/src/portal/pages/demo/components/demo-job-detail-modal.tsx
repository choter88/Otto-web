// Mirrors: otto-job-tracker/client/src/components/job-details-modal.tsx
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Hash,
  Info,
  Link2,
  MessageSquare,
  Phone,
  Save,
  Send,
  Share2,
  Star,
  StickyNote,
  User,
} from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import DemoFeatureTeaser from "./demo-feature-teaser";
import { format, formatDistanceToNow } from "date-fns";
import {
  getColorForBadge,
  getDefaultStatusColor,
  getDefaultJobTypeColor,
  getDefaultDestinationColor,
} from "@/lib/default-colors";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";
import { buildTrackStatuses, getStepIndex } from "../demo-lifecycle";

function toTitleCase(value: string) {
  return value.replace(/_/g, " ").split(" ").map((w) => w ? w.charAt(0).toUpperCase() + w.slice(1) : "").join(" ");
}

function getBadgeStyle(id: string, items: Array<{ id: string; hsl?: string; color: string }>, fallbackFn: (id: string) => any) {
  const item = items.find((i) => i.id === id);
  if (item?.hsl) return getColorForBadge(item.hsl);
  if (item?.color) return getColorForBadge(item.color);
  const def = fallbackFn(id);
  if (def) return getColorForBadge(def.hsl);
  return { background: "hsl(220 14% 96%)", text: "hsl(220 9% 46%)" };
}

function getLabel(id: string, items: Array<{ id: string; label: string }>) {
  return items.find((i) => i.id === id)?.label || toTitleCase(id);
}

export default function DemoJobDetailModal() {
  const {
    jobs, selectedJobId, selectedJobDetailTab, officeSettings, flaggedJobIds, flags,
    getJobComments, getJobHistory, getJobLinkedGroup, getUserById,
    isJobOverdue, dispatch,
  } = useDemoContext();

  const { customStatuses, customJobTypes, customOrderDestinations, customColumns } = officeSettings;

  const [newComment, setNewComment] = useState("");
  const [starDialogOpen, setStarDialogOpen] = useState(false);
  const [starNote, setStarNote] = useState("");

  const job = jobs.find((j) => j.id === selectedJobId);
  const open = !!job;

  const handleClose = () => {
    dispatch({ type: "SET_SELECTED_JOB", jobId: null });
    setNewComment("");
  };

  const setActiveTab = (tab: string) => dispatch({ type: "SET_SELECTED_JOB_DETAIL_TAB", tab });

  if (!job) return null;

  const comments = getJobComments(job.id);
  const history = getJobHistory(job.id);
  const linkedGroup = getJobLinkedGroup(job.id);
  const linkedJobs = linkedGroup
    ? jobs.filter((j) => linkedGroup.jobIds.includes(j.id) && j.id !== job.id)
    : [];
  const activeTab = selectedJobDetailTab === "related" && linkedJobs.length === 0
    ? "overview"
    : selectedJobDetailTab;

  const isFlagged = flaggedJobIds.has(job.id);
  const flag = flags.find((f) => f.jobId === job.id);
  const overdue = isJobOverdue(job);
  const creator = getUserById(job.createdBy);

  const statusStyle = getBadgeStyle(job.status, customStatuses, getDefaultStatusColor);
  const typeStyle = getBadgeStyle(job.jobType, customJobTypes, getDefaultJobTypeColor);
  const destStyle = getBadgeStyle(job.orderDestination, customOrderDestinations, (id) => {
    const label = customOrderDestinations.find((d) => d.id === id)?.label || toTitleCase(id);
    return getDefaultDestinationColor(label) || getDefaultDestinationColor(id);
  });

  const patientDisplayName = `${job.patientFirstName} ${job.patientLastName}`.trim() || "Unnamed patient";
  const initials = patientDisplayName.split(" ").filter(Boolean).slice(0, 2).map((s) => s[0] || "").join("").toUpperCase() || "?";

  const trackStatuses = buildTrackStatuses(customStatuses);
  const currentStepIdx = getStepIndex(trackStatuses, job.status);
  const nextStatus = currentStepIdx >= 0 && currentStepIdx < trackStatuses.length - 1
    ? trackStatuses[currentStepIdx + 1]
    : null;
  const previousStatus = currentStepIdx > 0 ? trackStatuses[currentStepIdx - 1] : null;

  const lastUpdatedRelative = (() => {
    try { return formatDistanceToNow(new Date(job.updatedAt), { addSuffix: true }); } catch { return ""; }
  })();

  const handleAddComment = () => {
    const content = newComment.trim();
    if (!content) return;
    dispatch({ type: "ADD_COMMENT", jobId: job.id, content });
    setNewComment("");
  };

  const handleToggleStar = () => {
    if (isFlagged) {
      dispatch({ type: "TOGGLE_FLAG", jobId: job.id });
    } else {
      setStarNote("");
      setStarDialogOpen(true);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
        <DialogContent
          className="max-w-[1013px] w-[min(1013px,calc(100vw-48px))] h-[min(720px,calc(100vh-64px))] p-0 overflow-hidden flex flex-col gap-0 [&>button[type=button]]:top-[22px] [&>button[type=button]]:right-5"
        >
          {/* Header */}
          <div className="flex items-center gap-3 px-6 py-[18px] border-b border-otto-hairline">
            <h3 className="font-display text-[20px] font-medium tracking-[-0.025em] text-otto-ink dark:text-gray-100 m-0 truncate">
              {patientDisplayName}
            </h3>
            <Badge
              className="border-0 shrink-0"
              style={{ backgroundColor: statusStyle.background, color: statusStyle.text }}
            >
              {getLabel(job.status, customStatuses)}
            </Badge>
            {job.isRedoJob && (
              <Badge className="border-0 shrink-0 bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">
                REDO
              </Badge>
            )}
            {overdue && (
              <Badge className="border-0 shrink-0 bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">
                OVERDUE
              </Badge>
            )}
            <span className="flex-1" />
            <button
              type="button"
              onClick={handleToggleStar}
              className={cn(
                "h-8 px-2.5 rounded-md grid grid-flow-col items-center gap-1.5 shrink-0 text-[12.5px] font-medium transition-colors mr-8",
                isFlagged
                  ? "bg-amber-100/60 text-amber-700 hover:bg-amber-100 ring-1 ring-amber-500/20 dark:bg-amber-900/30 dark:text-amber-400"
                  : "text-otto-ink-muted hover:bg-otto-hairline/60 hover:text-otto-ink",
              )}
              aria-pressed={isFlagged}
              title={isFlagged ? "Remove your star" : "Star this job"}
            >
              <Star className={cn("h-4 w-4", isFlagged ? "fill-amber-500 text-amber-500" : "text-current")} aria-hidden />
              <span className="hidden sm:inline">{isFlagged ? "Starred" : "Star"}</span>
            </button>
          </div>

          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex-1 flex flex-col min-h-0"
          >
            <TabsList className="flex h-[40px] shrink-0 bg-transparent p-0 px-4 border-b border-otto-hairline rounded-none justify-start gap-0">
              <TabsTrigger
                value="overview"
                className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-otto-ink data-[state=active]:dark:text-gray-100 data-[state=active]:border-b-2 data-[state=active]:border-otto-ink dark:data-[state=active]:border-gray-100 rounded-none px-3.5 py-2.5 -mb-px text-[13px] font-medium text-otto-ink-muted hover:text-otto-ink dark:hover:text-gray-200 gap-1.5"
              >
                <Info className="h-[14px] w-[14px]" />
                Overview
              </TabsTrigger>
              <TabsTrigger
                value="comments"
                className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-otto-ink data-[state=active]:dark:text-gray-100 data-[state=active]:border-b-2 data-[state=active]:border-otto-ink dark:data-[state=active]:border-gray-100 rounded-none px-3.5 py-2.5 -mb-px text-[13px] font-medium text-otto-ink-muted hover:text-otto-ink dark:hover:text-gray-200 gap-1.5"
              >
                <MessageSquare className="h-[14px] w-[14px]" />
                Comments
                {comments.length > 0 && (
                  <span className="text-[11px] font-mono text-otto-ink-muted">({comments.length})</span>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="tracking"
                className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-otto-ink data-[state=active]:dark:text-gray-100 data-[state=active]:border-b-2 data-[state=active]:border-otto-ink dark:data-[state=active]:border-gray-100 rounded-none px-3.5 py-2.5 -mb-px text-[13px] font-medium text-otto-ink-muted hover:text-otto-ink dark:hover:text-gray-200 gap-1.5"
              >
                <Share2 className="h-[14px] w-[14px]" />
                Patient tracking
              </TabsTrigger>
              {linkedJobs.length > 0 && (
                <TabsTrigger
                  value="related"
                  className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-otto-ink data-[state=active]:dark:text-gray-100 data-[state=active]:border-b-2 data-[state=active]:border-otto-ink dark:data-[state=active]:border-gray-100 rounded-none px-3.5 py-2.5 -mb-px text-[13px] font-medium text-otto-ink-muted hover:text-otto-ink dark:hover:text-gray-200 gap-1.5"
                >
                  <Link2 className="h-[14px] w-[14px]" />
                  Related
                  <span className="text-[11px] font-mono text-otto-ink-muted">{linkedJobs.length + 1}</span>
                </TabsTrigger>
              )}
            </TabsList>

            {/* Overview tab */}
            <TabsContent
              forceMount
              value="overview"
              className="mt-0 flex-1 min-h-0 overflow-y-auto px-6 py-5 data-[state=inactive]:hidden"
            >
              {/* Important note banner (if flagged) */}
              {isFlagged && flag?.importantNote && (
                <div className="mb-5 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm">
                  <div className="flex items-center gap-2 mb-1 font-medium text-amber-800 dark:text-amber-200">
                    <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                    Important Note
                  </div>
                  <p className="text-amber-700 dark:text-amber-300 m-0">{flag.importantNote}</p>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-7">
                {/* Left column: Patient & Order */}
                <div>
                  <h4 className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.10em] text-otto-ink-muted mb-3">
                    <User className="h-3 w-3" aria-hidden />
                    Patient &amp; Order
                  </h4>
                  <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-3 text-[13px]">
                    <dt className="text-otto-ink-muted pt-0.5">Patient</dt>
                    <dd className="m-0 flex items-center gap-2">
                      <span
                        className="w-7 h-7 rounded-full grid place-items-center text-[10.5px] font-semibold tracking-wider shrink-0 ring-1 ring-inset ring-otto-hairline"
                        style={{ backgroundColor: statusStyle.background, color: statusStyle.text }}
                        aria-hidden
                      >
                        {initials}
                      </span>
                      <span className="font-medium text-otto-ink dark:text-gray-100">{patientDisplayName}</span>
                    </dd>

                    <dt className="text-otto-ink-muted pt-0.5">Phone</dt>
                    <dd className="m-0 flex items-center gap-1.5">
                      <span className="font-mono text-[12.5px] text-otto-ink dark:text-gray-200">{job.phone || "—"}</span>
                      {job.phone && (
                        <button
                          type="button"
                          className="w-6 h-6 rounded grid place-items-center text-otto-indigo-strong hover:bg-[var(--otto-indigo-soft)] transition-colors"
                          aria-label="Call"
                          title="Call"
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </dd>

                    <dt className="text-otto-ink-muted pt-0.5">Tray #</dt>
                    <dd className="m-0 font-mono text-[12.5px] text-otto-ink dark:text-gray-200">{job.trayNumber || "—"}</dd>

                    <dt className="text-otto-ink-muted pt-0.5">Order ID</dt>
                    <dd className="m-0 font-mono text-[12.5px] text-otto-ink dark:text-gray-200">{job.orderId}</dd>

                    <dt className="text-otto-ink-muted pt-0.5">Job type</dt>
                    <dd className="m-0">
                      <Badge className="border-0" style={{ backgroundColor: typeStyle.background, color: typeStyle.text }}>
                        {getLabel(job.jobType, customJobTypes)}
                      </Badge>
                    </dd>

                    <dt className="text-otto-ink-muted pt-0.5">Sent to</dt>
                    <dd className="m-0">
                      <Badge className="border-0 bg-otto-paper text-otto-ink dark:text-gray-200">
                        <span className="w-1.5 h-1.5 rounded-full mr-1.5" style={{ background: destStyle.text }} />
                        {getLabel(job.orderDestination, customOrderDestinations)}
                      </Badge>
                    </dd>

                    <dt className="text-otto-ink-muted pt-0.5">Created by</dt>
                    <dd className="m-0 font-medium text-otto-ink dark:text-gray-200">
                      {creator ? `${creator.firstName} ${creator.lastName}` : "—"}
                    </dd>

                    <dt className="text-otto-ink-muted pt-0.5">Created</dt>
                    <dd className="m-0 font-mono text-[12.5px] text-otto-ink dark:text-gray-200">
                      {format(new Date(job.createdAt), "MMM d · HH:mm")}
                    </dd>

                    <dt className="text-otto-ink-muted pt-0.5">Updated</dt>
                    <dd className="m-0 font-mono text-[12.5px] text-otto-ink dark:text-gray-200">
                      {lastUpdatedRelative}
                    </dd>
                  </dl>

                  {customColumns.length > 0 && (
                    <>
                      <div className="border-t border-otto-hairline my-5" />
                      <h4 className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.10em] text-otto-ink-muted mb-3">
                        <Hash className="h-3 w-3" aria-hidden />
                        Custom fields
                      </h4>
                      <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-3 text-[13px]">
                        {customColumns.map((column) => {
                          const value = job.customColumnValues?.[column.id];
                          const display = value || "—";
                          return (
                            <div key={column.id} className="contents">
                              <dt className="text-otto-ink-muted pt-0.5">{column.name}</dt>
                              <dd className="m-0 font-medium text-otto-ink dark:text-gray-200">{display}</dd>
                            </div>
                          );
                        })}
                      </dl>
                    </>
                  )}

                  <div className="border-t border-otto-hairline my-5" />
                  <h4 className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.10em] text-otto-ink-muted mb-3">
                    <StickyNote className="h-3 w-3" aria-hidden />
                    Notes
                  </h4>
                  <div className="rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/40 dark:border-amber-800/30 border-l-[3px] border-l-amber-500/60 px-3.5 py-2.5 text-[13px] leading-relaxed text-otto-ink dark:text-gray-200 min-h-[60px]">
                    {job.notes?.trim() ? (
                      <p className="whitespace-pre-wrap m-0">{job.notes}</p>
                    ) : (
                      <p className="text-otto-ink-muted italic m-0">No notes added.</p>
                    )}
                  </div>
                </div>

                {/* Right column: Timeline */}
                <div>
                  <h4 className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.10em] text-otto-ink-muted mb-3">
                    <Clock3 className="h-3 w-3" aria-hidden />
                    Timeline
                  </h4>
                  <div className="relative pl-[18px]">
                    <span className="absolute left-[5px] top-2 bottom-2 w-[1.5px] bg-otto-hairline" aria-hidden />
                    {trackStatuses.map((s) => {
                      const stepIdx = trackStatuses.findIndex((t) => t.id === s.id);
                      const isPast = stepIdx < currentStepIdx;
                      const isCurrent = stepIdx === currentStepIdx;
                      const entry = history.find((e) => e.newStatus === s.id);
                      const actor = entry ? getUserById(entry.changedBy) : null;
                      const actorName = actor ? `${actor.firstName} ${actor.lastName}` : entry ? "System" : null;
                      const stepStyle = isPast ? getBadgeStyle(s.id, customStatuses, getDefaultStatusColor) : null;
                      return (
                        <div key={s.id} className="relative py-1.5">
                          <span
                            className={cn(
                              "absolute -left-[17px] top-2 w-[9px] h-[9px] rounded-full",
                              isCurrent && "bg-otto-indigo ring-[1.5px] ring-otto-indigo shadow-[0_0_0_4px_var(--otto-indigo-soft)]",
                              !isPast && !isCurrent && "bg-white dark:bg-gray-900 ring-[1.5px] ring-gray-300 dark:ring-gray-600",
                            )}
                            style={
                              stepStyle
                                ? { backgroundColor: stepStyle.text, boxShadow: `0 0 0 1.5px ${stepStyle.text}` }
                                : undefined
                            }
                            aria-hidden
                          />
                          <div className={cn(
                            "text-[13px] leading-tight",
                            isCurrent ? "font-semibold text-otto-ink dark:text-gray-100" : "font-medium text-otto-ink dark:text-gray-100",
                            !isPast && !isCurrent && "text-otto-ink-muted",
                          )}>
                            {s.label}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            {entry ? (
                              <>
                                <span className="text-[11.5px] text-otto-ink-muted">{actorName}</span>
                                <span className="font-mono text-[11px] text-otto-ink-muted">
                                  {format(new Date(entry.changedAt), "MMM d · HH:mm")}
                                </span>
                              </>
                            ) : isCurrent ? (
                              <span className="text-[11.5px] text-otto-indigo-strong italic">in progress · now</span>
                            ) : (
                              <span className="text-[11.5px] text-gray-400 italic">pending</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* Comments tab */}
            <TabsContent
              forceMount
              value="comments"
              className="mt-0 flex-1 min-h-0 overflow-hidden flex flex-col data-[state=inactive]:hidden"
            >
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                {comments.length === 0 && (
                  <div className="text-center py-12 text-otto-ink-muted text-sm">
                    No comments yet. Add one below.
                  </div>
                )}
                {comments.map((comment) => {
                  const author = getUserById(comment.authorId);
                  return (
                    <div key={comment.id} className="flex gap-3">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 text-white tracking-wide"
                        style={{ background: "linear-gradient(140deg, #284c87, #1c3661)" }}
                      >
                        {author ? `${author.firstName[0]}${author.lastName[0]}` : "?"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-otto-ink dark:text-gray-100">
                            {author ? `${author.firstName} ${author.lastName}` : "Unknown"}
                          </span>
                          <span className="text-xs font-mono text-otto-ink-muted">
                            {format(new Date(comment.createdAt), "MMM d · HH:mm")}
                          </span>
                        </div>
                        <p className="text-sm mt-0.5 whitespace-pre-wrap text-gray-700 dark:text-gray-300">
                          {comment.content}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="border-t border-otto-hairline px-6 py-3 flex gap-2 bg-otto-paper dark:bg-gray-900/40">
                <Textarea
                  placeholder="Add a comment..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  className="min-h-[48px] text-sm resize-none bg-white dark:bg-gray-900"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && newComment.trim()) {
                      e.preventDefault();
                      handleAddComment();
                    }
                  }}
                />
                <Button
                  size="sm"
                  className="shrink-0 h-auto bg-otto-indigo hover:bg-otto-indigo-strong text-white"
                  disabled={!newComment.trim()}
                  onClick={handleAddComment}
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </TabsContent>

            {/* Patient tracking tab */}
            <TabsContent value="tracking" className="flex-1 min-h-0 overflow-y-auto m-0 p-4">
              <DemoFeatureTeaser
                title="Patient tracking links"
                pitch="Every job can get a private, no-login status page for the patient — no PHI, just where their order is. Share it by text or QR; you control what each status reveals."
                clipKey="tracking"
                bullets={[
                  "Auto-generated per job (opt-out anytime)",
                  "QR code + copy-ready patient message",
                  "Patient sees status, never your internal notes",
                ]}
              />
            </TabsContent>

            {/* Related tab */}
            {linkedJobs.length > 0 && (
              <TabsContent
                forceMount
                value="related"
                className="mt-0 flex-1 min-h-0 overflow-y-auto px-6 py-5 data-[state=inactive]:hidden"
              >
                <p className="text-xs text-otto-ink-muted mb-3">
                  Linked jobs for this patient group.
                </p>
                <div className="border border-otto-hairline rounded-lg overflow-hidden bg-white dark:bg-gray-900">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-otto-paper dark:bg-gray-800/40 border-b border-otto-hairline">
                        <th className="text-left px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-otto-ink-muted">Patient</th>
                        <th className="text-left px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-otto-ink-muted">Type</th>
                        <th className="text-left px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-otto-ink-muted">Status</th>
                        <th className="text-left px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-otto-ink-muted">Lab</th>
                        <th className="text-left px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-otto-ink-muted">Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Current job */}
                      <tr className="border-b border-otto-hairline bg-[var(--otto-indigo-soft)]/40">
                        <td className="px-3 py-2 text-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-otto-ink dark:text-gray-100">{patientDisplayName}</span>
                            <span className="text-otto-ink-muted">(this job)</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs">
                          <Badge className="text-xs border-0" style={{ backgroundColor: typeStyle.background, color: typeStyle.text }}>
                            {getLabel(job.jobType, customJobTypes)}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-xs">
                          <Badge className="text-xs border-0" style={{ backgroundColor: statusStyle.background, color: statusStyle.text }}>
                            {getLabel(job.status, customStatuses)}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-xs">
                          <Badge className="text-xs border-0" style={{ backgroundColor: destStyle.background, color: destStyle.text }}>
                            {getLabel(job.orderDestination, customOrderDestinations)}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-xs text-otto-ink-muted">
                          {format(new Date(job.createdAt), "MMM d, yyyy")}
                        </td>
                      </tr>
                      {/* Related jobs */}
                      {linkedJobs.map((rj) => {
                        const rjStatus = getBadgeStyle(rj.status, customStatuses, getDefaultStatusColor);
                        const rjType = getBadgeStyle(rj.jobType, customJobTypes, getDefaultJobTypeColor);
                        const rjDest = getBadgeStyle(rj.orderDestination, customOrderDestinations, (id) => {
                          const lbl = customOrderDestinations.find((d) => d.id === id)?.label || toTitleCase(id);
                          return getDefaultDestinationColor(lbl) || getDefaultDestinationColor(id);
                        });
                        return (
                          <tr
                            key={rj.id}
                            className="border-b last:border-b-0 border-otto-hairline hover:bg-otto-paper/60 cursor-pointer transition-colors"
                            onClick={() => dispatch({ type: "SET_SELECTED_JOB", jobId: rj.id })}
                          >
                            <td className="px-3 py-2 text-xs">
                              <span className="font-medium text-otto-ink dark:text-gray-100">
                                {rj.patientFirstName} {rj.patientLastName}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-xs">
                              <Badge className="text-xs border-0" style={{ backgroundColor: rjType.background, color: rjType.text }}>
                                {getLabel(rj.jobType, customJobTypes)}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-xs">
                              <Badge className="text-xs border-0" style={{ backgroundColor: rjStatus.background, color: rjStatus.text }}>
                                {getLabel(rj.status, customStatuses)}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-xs">
                              <Badge className="text-xs border-0" style={{ backgroundColor: rjDest.background, color: rjDest.text }}>
                                {getLabel(rj.orderDestination, customOrderDestinations)}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-xs text-otto-ink-muted">
                              {format(new Date(rj.createdAt), "MMM d, yyyy")}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </TabsContent>
            )}
          </Tabs>

          {/* Footer — three-zone */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-6 py-3.5 border-t border-otto-hairline bg-otto-paper dark:bg-gray-900/40">
            <span className="flex items-center gap-1.5 text-[11.5px] font-mono text-otto-ink-muted justify-self-start">
              {lastUpdatedRelative ? (
                <>
                  <Clock3 className="h-3 w-3" aria-hidden />
                  Updated {lastUpdatedRelative}
                </>
              ) : null}
            </span>
            <div className="flex items-center gap-2 justify-self-center">
              {previousStatus && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => dispatch({ type: "UPDATE_JOB_STATUS", jobId: job.id, newStatus: previousStatus.id })}
                >
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Revert to {previousStatus.label}
                </Button>
              )}
              {nextStatus && (
                <Button
                  size="sm"
                  className="bg-otto-indigo hover:bg-otto-indigo-strong text-white"
                  onClick={() => dispatch({ type: "UPDATE_JOB_STATUS", jobId: job.id, newStatus: nextStatus.id })}
                >
                  Advance to {nextStatus.label}
                  <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2 justify-self-end">
              <Button variant="ghost" size="sm" onClick={handleClose}>
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Star this job — note required */}
      <Dialog open={starDialogOpen} onOpenChange={(o) => { if (!o) { setStarDialogOpen(false); setStarNote(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle asChild>
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-500 fill-amber-500" aria-hidden />
                <h3 className="font-display text-[18px] font-medium tracking-[-0.02em] text-otto-ink dark:text-gray-100 m-0">
                  Star this job
                </h3>
              </div>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5">
            <p className="text-[12.5px] text-otto-ink-muted">
              Why are you starring this? Your team sees this note on the Starred page so they know what to keep an eye on.
            </p>
            <Textarea
              value={starNote}
              onChange={(e) => setStarNote(e.target.value)}
              placeholder="e.g. Patient called twice asking about status, needs follow-up by Friday…"
              rows={4}
              autoFocus
              className="resize-none bg-amber-50/40 dark:bg-amber-950/20 border-amber-200/40 dark:border-amber-800/30"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => { setStarDialogOpen(false); setStarNote(""); }}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-otto-indigo hover:bg-otto-indigo-strong text-white"
              disabled={!starNote.trim()}
              onClick={() => {
                if (starNote.trim()) {
                  dispatch({ type: "TOGGLE_FLAG", jobId: job.id, note: starNote.trim() });
                  setStarDialogOpen(false);
                  setStarNote("");
                }
              }}
            >
              <Save className="h-3.5 w-3.5 mr-1.5" />
              Star job
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
