// Mirrors: otto-job-tracker/client/src/pages/important-jobs.tsx
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Star, NotebookPen, MessageSquare } from "lucide-react";
import { format } from "date-fns";
import { getColorForBadge, getDefaultStatusColor, getDefaultJobTypeColor } from "@/lib/default-colors";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";

function toTitleCase(value: string) {
  return value.replace(/_/g, " ").split(" ").map((w) => w ? w.charAt(0).toUpperCase() + w.slice(1) : "").join(" ");
}

export default function DemoImportant() {
  const { jobs, flags, officeSettings, commentCounts, getUserById, dispatch } = useDemoContext();
  const { customStatuses, customJobTypes, customOrderDestinations } = officeSettings;

  const flaggedJobs = flags.map((flag) => {
    const job = jobs.find((j) => j.id === flag.jobId);
    if (!job) return null;
    return { ...job, flag };
  }).filter(Boolean) as Array<(typeof jobs)[number] & { flag: (typeof flags)[number] }>;

  if (flaggedJobs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Star className="h-10 w-10 text-muted-foreground mb-3" />
        <h3 className="text-lg font-semibold mb-1">No jobs flagged as important</h3>
        <p className="text-sm text-muted-foreground max-w-sm">
          Star jobs from the Worklist to track them here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {flaggedJobs.map((job) => {
        const statusItem = customStatuses.find((s) => s.id === job.status);
        const statusStyle = statusItem?.hsl ? getColorForBadge(statusItem.hsl) : (() => { const d = getDefaultStatusColor(job.status); return d ? getColorForBadge(d.hsl) : { background: "hsl(220 14% 96%)", text: "hsl(220 9% 46%)" }; })();
        const typeItem = customJobTypes.find((t) => t.id === job.jobType);
        const typeStyle = typeItem?.hsl ? getColorForBadge(typeItem.hsl) : (() => { const d = getDefaultJobTypeColor(job.jobType); return d ? getColorForBadge(d.hsl) : { background: "hsl(220 14% 96%)", text: "hsl(220 9% 46%)" }; })();
        const destLabel = customOrderDestinations.find((d) => d.id === job.orderDestination)?.label || toTitleCase(job.orderDestination);
        const flagUser = getUserById(job.flag.userId);
        const count = commentCounts[job.id] || 0;

        return (
          <Card
            key={job.id}
            className="hover:shadow-md transition-shadow cursor-pointer"
            onClick={() => dispatch({ type: "SET_SELECTED_JOB", jobId: job.id })}
          >
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <CardTitle className="text-base truncate">
                    {job.patientFirstName} {job.patientLastName}
                  </CardTitle>
                  {job.isRedoJob && (
                    <Badge className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 text-[11px] px-1.5 py-0 h-5">REDO</Badge>
                  )}
                  <Badge className="border-0 text-xs" style={{ backgroundColor: typeStyle.background, color: typeStyle.text }}>
                    {typeItem?.label || toTitleCase(job.jobType)}
                  </Badge>
                  <Badge className="border-0 text-xs" style={{ backgroundColor: statusStyle.background, color: statusStyle.text }}>
                    {statusItem?.label || toTitleCase(job.status)}
                  </Badge>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 shrink-0"
                  onClick={(e) => { e.stopPropagation(); dispatch({ type: "TOGGLE_FLAG", jobId: job.id }); }}
                >
                  <Star className="h-4 w-4 fill-yellow-500 text-yellow-500" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {/* Metadata row */}
              <div className="text-xs text-muted-foreground truncate">
                {destLabel}
                {" \u00b7 "}Created {format(new Date(job.createdAt), "MMM d, yyyy")}
                {flagUser && <>{" \u00b7 "}Flagged by {flagUser.firstName} {flagUser.lastName}</>}
              </div>

              {/* Note */}
              <div className="flex items-start gap-2">
                <NotebookPen className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0" />
                <p className={cn("text-sm truncate", job.flag.importantNote ? "text-foreground" : "text-muted-foreground")}>
                  {job.flag.importantNote || "No important note yet."}
                </p>
              </div>

              {/* Comment count */}
              {count > 0 && (
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MessageSquare className="h-3 w-3" />
                  {count} comment{count !== 1 ? "s" : ""}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
