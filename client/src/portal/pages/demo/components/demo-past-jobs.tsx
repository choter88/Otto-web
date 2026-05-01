// Mirrors: otto-job-tracker/client/src/components/past-jobs.tsx
import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, CheckCircle, XCircle, Archive } from "lucide-react";
import { format, startOfMonth, startOfQuarter, startOfYear, subMonths } from "date-fns";
import { getColorForBadge, getDefaultJobTypeColor, getDefaultDestinationColor } from "@/lib/default-colors";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";

function toTitleCase(value: string) {
  return value.replace(/_/g, " ").split(" ").map((w) => w ? w.charAt(0).toUpperCase() + w.slice(1) : "").join(" ");
}

const DATE_PRESETS = [
  { id: "month", label: "This Month" },
  { id: "quarter", label: "This Quarter" },
  { id: "trailing12", label: "Trailing 12 Months" },
  { id: "ytd", label: "Year to Date" },
  { id: "all", label: "All Time" },
] as const;

function presetCutoff(id: string): number {
  const now = new Date();
  switch (id) {
    case "month": return startOfMonth(now).getTime();
    case "quarter": return startOfQuarter(now).getTime();
    case "trailing12": return subMonths(now, 12).getTime();
    case "ytd": return startOfYear(now).getTime();
    case "all":
    default: return 0;
  }
}

export default function DemoPastJobs() {
  const { archivedJobs, officeSettings } = useDemoContext();
  const { customJobTypes, customOrderDestinations } = officeSettings;

  const [nameSearch, setNameSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [datePreset, setDatePreset] = useState<string>("all");

  const filtered = useMemo(() => {
    const cutoff = presetCutoff(datePreset);
    return archivedJobs.filter((job) => {
      if (cutoff > 0 && job.archivedAt < cutoff) return false;
      if (nameSearch) {
        const q = nameSearch.toLowerCase();
        if (!job.patientFirstName.toLowerCase().includes(q) && !job.patientLastName.toLowerCase().includes(q)) return false;
      }
      if (statusFilter !== "all" && job.finalStatus !== statusFilter) return false;
      return true;
    }).sort((a, b) => b.archivedAt - a.archivedAt);
  }, [archivedJobs, nameSearch, statusFilter, datePreset]);

  const completedCount = archivedJobs.filter((j) => j.finalStatus === "completed").length;

  return (
    <div className="space-y-4">
      {/* Subtitle + count */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-otto-ink-muted">Completed and cancelled jobs</p>
        <Badge variant="secondary" className="text-sm">
          {completedCount} Completed
        </Badge>
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search by name..."
            value={nameSearch}
            onChange={(e) => setNameSearch(e.target.value)}
            className="pl-8 h-8 w-56 text-sm"
          />
        </div>
        <Select value={datePreset} onValueChange={setDatePreset}>
          <SelectTrigger className="h-8 w-auto min-w-[160px] text-xs">
            <SelectValue placeholder="Date Range" />
          </SelectTrigger>
          <SelectContent>
            {DATE_PRESETS.map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8 w-auto min-w-[140px] text-xs">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Archive className="h-10 w-10 text-muted-foreground mb-3" />
          <h3 className="text-base font-semibold mb-1">No Past Jobs</h3>
          <p className="text-sm text-muted-foreground">
            {nameSearch || statusFilter !== "all" ? "No jobs match your filters." : "Archived jobs will appear here."}
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <Table className="text-[13px] [&_th]:h-10 [&_th]:px-2.5 [&_th]:text-[12px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-muted-foreground [&_td]:px-2.5 [&_td]:py-2.5">
            <TableHeader>
              <TableRow>
                <TableHead>Patient</TableHead>
                <TableHead>Job Type</TableHead>
                <TableHead>Destination</TableHead>
                <TableHead>Final Status</TableHead>
                <TableHead>Completed Date</TableHead>
                <TableHead>Original Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((job, index) => {
                const typeItem = customJobTypes.find((t) => t.id === job.jobType);
                const typeStyle = typeItem?.hsl ? getColorForBadge(typeItem.hsl) : typeItem?.color ? getColorForBadge(typeItem.color) : (() => { const d = getDefaultJobTypeColor(job.jobType); return d ? getColorForBadge(d.hsl) : { background: "hsl(220 14% 96%)", text: "hsl(220 9% 46%)" }; })();
                const destItem = customOrderDestinations.find((d) => d.id === job.orderDestination);
                const destStyle = destItem?.hsl ? getColorForBadge(destItem.hsl) : destItem?.color ? getColorForBadge(destItem.color) : (() => { const d = getDefaultDestinationColor(destItem?.label || toTitleCase(job.orderDestination)); return d ? getColorForBadge(d.hsl) : { background: "hsl(220 14% 96%)", text: "hsl(220 9% 46%)" }; })();

                const StatusIcon = job.finalStatus === "completed" ? CheckCircle : XCircle;
                const statusColor = job.finalStatus === "completed"
                  ? { background: "hsl(142 76% 32% / 0.15)", text: "hsl(142 76% 32%)" }
                  : { background: "hsl(0 72% 48% / 0.15)", text: "hsl(0 72% 48%)" };

                return (
                  <TableRow
                    key={job.id}
                    className={cn(
                      "transition-colors",
                      index % 2 === 0 ? "bg-muted/30 hover:bg-muted/50" : "bg-card hover:bg-muted/30",
                    )}
                  >
                    <TableCell className="font-medium">{job.patientFirstName} {job.patientLastName}</TableCell>
                    <TableCell>
                      <Badge className="border-0 text-xs" style={{ backgroundColor: typeStyle.background, color: typeStyle.text }}>
                        {typeItem?.label || toTitleCase(job.jobType)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge className="border-0 text-xs" style={{ backgroundColor: destStyle.background, color: destStyle.text }}>
                        {destItem?.label || toTitleCase(job.orderDestination)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge className="border-0 text-xs gap-1" style={{ backgroundColor: statusColor.background, color: statusColor.text }}>
                        <StatusIcon className="h-3 w-3" />
                        {toTitleCase(job.finalStatus)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground leading-tight">
                      <div>{format(new Date(job.archivedAt), "MMM d, yyyy")}</div>
                      <div className="text-xs">{format(new Date(job.archivedAt), "h:mm a")}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {format(new Date(job.originalCreatedAt), "MMM d, yyyy")}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Showing {filtered.length} archived job{filtered.length !== 1 ? "s" : ""}
      </p>
    </div>
  );
}
