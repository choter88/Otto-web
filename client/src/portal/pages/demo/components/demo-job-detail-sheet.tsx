// Mirrors: otto-job-tracker/client/src/components/job-details-modal.tsx
import { useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Clock3, History, MessageSquare, Star, Send } from "lucide-react";
import { format } from "date-fns";
import { getColorForBadge, getDefaultStatusColor, getDefaultJobTypeColor, getDefaultDestinationColor } from "@/lib/default-colors";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";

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

export default function DemoJobDetailSheet() {
  const {
    jobs, selectedJobId, selectedJobDetailTab, officeSettings, flaggedJobIds, flags,
    getJobComments, getJobHistory, getJobLinkedGroup, getUserById,
    isJobOverdue, dispatch,
  } = useDemoContext();

  const { customStatuses, customJobTypes, customOrderDestinations, customColumns } = officeSettings;

  const [newComment, setNewComment] = useState("");
  const [flagDialogOpen, setFlagDialogOpen] = useState(false);
  const [flagNote, setFlagNote] = useState("");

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

  const handleAddComment = () => {
    const content = newComment.trim();
    if (!content) return;
    dispatch({ type: "ADD_COMMENT", jobId: job.id, content });
    setNewComment("");
  };

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <SheetContent side="right" className="w-full sm:max-w-5xl flex flex-col p-0">
        <SheetHeader className="space-y-3 p-6 pb-0 pr-12">
          <div className="flex items-start justify-between gap-3">
            <div>
              <SheetTitle className="text-2xl">
                {job.patientFirstName} {job.patientLastName}
              </SheetTitle>
              <SheetDescription>
                {job.orderId} &middot; Created {format(new Date(job.createdAt), "MMM d, yyyy 'at' h:mm a")}
              </SheetDescription>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge className="border-0" style={{ backgroundColor: statusStyle.background, color: statusStyle.text }}>
                  {getLabel(job.status, customStatuses)}
                </Badge>
                <Badge className="border-0" style={{ backgroundColor: typeStyle.background, color: typeStyle.text }}>
                  {getLabel(job.jobType, customJobTypes)}
                </Badge>
                <Badge className="border-0" style={{ backgroundColor: destStyle.background, color: destStyle.text }}>
                  {getLabel(job.orderDestination, customOrderDestinations)}
                </Badge>
                {job.isRedoJob && (
                  <Badge className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">REDO</Badge>
                )}
                {overdue && (
                  <Badge className="border-0 bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">OVERDUE</Badge>
                )}
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0"
              onClick={() => {
                if (isFlagged) {
                  dispatch({ type: "TOGGLE_FLAG", jobId: job.id });
                } else {
                  setFlagDialogOpen(true);
                  setFlagNote("");
                }
              }}
            >
              <Star className={cn("h-4 w-4 mr-1", isFlagged ? "fill-yellow-500 text-yellow-500" : "text-muted-foreground")} />
              {isFlagged ? "Starred" : "Star"}
            </Button>
          </div>
        </SheetHeader>

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex-1 flex flex-col min-h-0 px-6 pb-6"
        >
          <TabsList className={cn("grid w-full bg-muted h-11 p-1 rounded-lg mt-4", linkedJobs.length > 0 ? "grid-cols-3" : "grid-cols-2")}>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="comments">
              Comments {comments.length > 0 && `(${comments.length})`}
            </TabsTrigger>
            {linkedJobs.length > 0 && <TabsTrigger value="related">Related ({linkedJobs.length})</TabsTrigger>}
          </TabsList>

          {/* ── Overview ── */}
          <TabsContent value="overview" className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1">
            <div className="space-y-6">
              {/* Flag note */}
              {isFlagged && flag?.importantNote && (
                <div className="rounded-md border border-yellow-200 dark:border-yellow-800 bg-yellow-50 dark:bg-yellow-950/30 p-3 text-sm">
                  <div className="flex items-center gap-2 mb-1 font-medium text-yellow-800 dark:text-yellow-200">
                    <Star className="h-3.5 w-3.5 fill-yellow-500 text-yellow-500" />
                    Important Note
                  </div>
                  <p className="text-yellow-700 dark:text-yellow-300">{flag.importantNote}</p>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Job Details */}
                <div className="rounded-md border border-border p-4 border-l-[3px] border-l-primary bg-card dark:bg-muted/30">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">Job Details</h3>
                  <div className="space-y-3 text-sm">
                    {[
                      ["Patient", `${job.patientFirstName} ${job.patientLastName}`],
                      ["Order ID", job.orderId],
                      ["Phone", job.phone || "—"],
                      ["Tray #", job.trayNumber || "—"],
                      ["Job Type", getLabel(job.jobType, customJobTypes)],
                      ["Destination", getLabel(job.orderDestination, customOrderDestinations)],
                      ["Created by", creator ? `${creator.firstName} ${creator.lastName}` : "—"],
                      ["Created", format(new Date(job.createdAt), "MMM d, yyyy h:mm a")],
                      ["Last updated", format(new Date(job.updatedAt), "MMM d, yyyy h:mm a")],
                    ].map(([label, value]) => (
                      <div key={label} className="flex items-start justify-between gap-3">
                        <span className="text-muted-foreground">{label}</span>
                        <span className="font-medium text-right">{value}</span>
                      </div>
                    ))}
                    {/* Inline status changer */}
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted-foreground">Status</span>
                      <Select value={job.status} onValueChange={(s) => dispatch({ type: "UPDATE_JOB_STATUS", jobId: job.id, newStatus: s })}>
                        <SelectTrigger className="w-auto h-auto border-none p-0 focus:ring-0 shadow-none">
                          <Badge className="border-0" style={{ backgroundColor: statusStyle.background, color: statusStyle.text }}>
                            {getLabel(job.status, customStatuses)}
                          </Badge>
                        </SelectTrigger>
                        <SelectContent>
                          {customStatuses.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* Notes & Custom Fields */}
                <div className="rounded-md border border-border p-4 border-l-[3px] border-l-green-500 bg-card dark:bg-muted/30">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">Notes & Custom Fields</h3>
                  <div className="space-y-3 text-sm">
                    <div>
                      <p className="text-muted-foreground mb-1">Notes</p>
                      <div className="rounded-md border border-border bg-muted/40 p-3 min-h-[60px]">
                        {job.notes?.trim() ? (
                          <p className="whitespace-pre-wrap">{job.notes}</p>
                        ) : (
                          <p className="text-muted-foreground">No notes added.</p>
                        )}
                      </div>
                    </div>
                    {customColumns.length > 0 && customColumns.map((col) => {
                      const value = job.customColumnValues?.[col.id];
                      return (
                        <div key={col.id} className="flex items-start justify-between gap-3">
                          <span className="text-muted-foreground">{col.name}</span>
                          <span className="font-medium text-right">{value || "—"}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Status History */}
              <div className="space-y-3 border-t border-border pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
                  <History className="h-3.5 w-3.5" />
                  Status History
                </h3>
                {history.length === 0 ? (
                  <div className="rounded-md border border-border p-6 text-center text-muted-foreground">
                    No status history available.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {history.map((entry) => {
                      const actor = getUserById(entry.changedBy);
                      const actorName = actor ? `${actor.firstName} ${actor.lastName}` : "System";
                      const oldLabel = entry.oldStatus ? getLabel(entry.oldStatus, customStatuses) : "Created";
                      const newLabel = getLabel(entry.newStatus, customStatuses);
                      return (
                        <div key={entry.id} className="rounded-md border border-border bg-muted/30 px-4 py-2.5 flex items-start gap-3">
                          <span className={cn(
                            "mt-1.5 w-2 h-2 rounded-full shrink-0",
                            entry.newStatus === "completed" ? "bg-green-500" :
                            entry.newStatus === "cancelled" ? "bg-red-400" :
                            entry.oldStatus === null ? "bg-blue-500" :
                            "bg-muted-foreground/50",
                          )} />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium">
                              {entry.oldStatus ? `${oldLabel} \u2192 ${newLabel}` : `Initial status: ${newLabel}`}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground flex items-center gap-2">
                              <span className="inline-flex items-center gap-1">
                                <Clock3 className="h-3 w-3" />
                                {format(new Date(entry.changedAt), "MMM d, yyyy h:mm a")}
                              </span>
                              <span>&middot;</span>
                              <span>{actorName}</span>
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* ── Comments ── */}
          <TabsContent value="comments" className="flex-1 min-h-0 mt-4 overflow-hidden flex flex-col">
            <div className="flex-1 overflow-y-auto space-y-4 pr-1 pb-4">
              {comments.length === 0 && (
                <div className="text-center py-12 text-muted-foreground text-sm">
                  No comments yet. Add one below.
                </div>
              )}
              {comments.map((comment) => {
                const author = getUserById(comment.authorId);
                return (
                  <div key={comment.id} className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-semibold shrink-0">
                      {author ? `${author.firstName[0]}${author.lastName[0]}` : "?"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">
                          {author ? `${author.firstName} ${author.lastName}` : "Unknown"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(comment.createdAt), "MMM d, yyyy h:mm a")}
                        </span>
                      </div>
                      <p className="text-sm mt-0.5 whitespace-pre-wrap">{comment.content}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="border-t border-border pt-3 flex gap-2">
              <Textarea
                placeholder="Add a comment..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                className="min-h-[48px] text-sm resize-none"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && newComment.trim()) {
                    e.preventDefault();
                    handleAddComment();
                  }
                }}
              />
              <Button
                size="sm"
                className="shrink-0 h-auto"
                disabled={!newComment.trim()}
                onClick={handleAddComment}
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </div>
          </TabsContent>

          {/* ── Related ── */}
          {linkedJobs.length > 0 && (
            <TabsContent value="related" className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1">
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Linked jobs for this patient group.
                </p>
                <div className="border rounded-lg overflow-hidden bg-white dark:bg-card">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-muted/50 border-b">
                        <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground">Patient</th>
                        <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground">Type</th>
                        <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground">Status</th>
                        <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground">Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Current job row */}
                      <tr className="border-b bg-primary/5">
                        <td className="px-3 py-2 text-xs font-medium">
                          {job.patientFirstName} {job.patientLastName} <span className="text-muted-foreground">(this job)</span>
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
                        <td className="px-3 py-2 text-xs text-muted-foreground">
                          {format(new Date(job.createdAt), "MMM d, yyyy")}
                        </td>
                      </tr>
                      {/* Related job rows */}
                      {linkedJobs.map((rj) => {
                        const rjStatusStyle = getBadgeStyle(rj.status, customStatuses, getDefaultStatusColor);
                        const rjTypeStyle = getBadgeStyle(rj.jobType, customJobTypes, getDefaultJobTypeColor);
                        return (
                          <tr
                            key={rj.id}
                            className="border-b last:border-b-0 hover:bg-muted/30 cursor-pointer transition-colors"
                            onClick={() => dispatch({ type: "SET_SELECTED_JOB", jobId: rj.id })}
                          >
                            <td className="px-3 py-2 text-xs font-medium">
                              {rj.patientFirstName} {rj.patientLastName}
                            </td>
                            <td className="px-3 py-2 text-xs">
                              <Badge className="text-xs border-0" style={{ backgroundColor: rjTypeStyle.background, color: rjTypeStyle.text }}>
                                {getLabel(rj.jobType, customJobTypes)}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-xs">
                              <Badge className="text-xs border-0" style={{ backgroundColor: rjStatusStyle.background, color: rjStatusStyle.text }}>
                                {getLabel(rj.status, customStatuses)}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-xs text-muted-foreground">
                              {format(new Date(rj.createdAt), "MMM d, yyyy")}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </TabsContent>
          )}
        </Tabs>
      </SheetContent>

      {/* Flag dialog — requires a note */}
      <Dialog open={flagDialogOpen} onOpenChange={setFlagDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Flag as Important</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <p className="text-sm text-muted-foreground mb-2">
              Add a note explaining why this job is important.
            </p>
            <Textarea
              value={flagNote}
              onChange={(e) => setFlagNote(e.target.value)}
              placeholder="e.g. Patient traveling next week — needs rush"
              rows={3}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFlagDialogOpen(false)}>Cancel</Button>
            <Button
              disabled={!flagNote.trim()}
              onClick={() => {
                if (job && flagNote.trim()) {
                  dispatch({ type: "TOGGLE_FLAG", jobId: job.id, note: flagNote.trim() });
                  setFlagDialogOpen(false);
                  setFlagNote("");
                }
              }}
            >
              <Star className="h-4 w-4 mr-1.5" />
              Flag as Important
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
