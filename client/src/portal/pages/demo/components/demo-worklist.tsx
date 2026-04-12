// Mirrors: otto-job-tracker/client/src/components/jobs-table.tsx
import { useState, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Search, Plus, ChevronUp, ChevronDown, Star, MessageSquare, X, Type, List, Link2 } from "lucide-react";
import DemoJobDialog from "./demo-job-dialog";
import { format } from "date-fns";
import { getColorForBadge, getDefaultStatusColor, getDefaultJobTypeColor, getDefaultDestinationColor } from "@/lib/default-colors";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";
import type { DemoJob } from "../demo-types";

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

interface EditableCellProps {
  value: any;
  columnType: string;
  options?: string[];
  onSave: (newValue: any) => void;
}

function EditableCell({ value, columnType, options, onSave }: EditableCellProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(String(value ?? ""));

  const hasValue = value !== null && value !== undefined && value !== "";
  const display = columnType === "date" && hasValue
    ? (() => { try { return format(new Date(value), "MMM d, yyyy"); } catch { return String(value); } })()
    : hasValue ? String(value) : "";

  const placeholder = columnType === "number" ? "0" : columnType === "date" ? "Select date..." : columnType === "select" ? "Select..." : "Add text...";
  const Icon = columnType === "select" ? List : Type;

  const save = () => {
    const trimmed = draft.trim();
    const newValue = columnType === "number" && trimmed ? Number(trimmed) : trimmed || null;
    if (newValue !== (value ?? null)) onSave(newValue);
    setOpen(false);
  };

  if (columnType === "select" && options && options.length > 0) {
    return (
      <Select value={value ?? "__none__"} onValueChange={(v) => { const next = v === "__none__" ? null : v; if (next !== (value ?? null)) onSave(next); }}>
        <SelectTrigger
          className="w-auto border-none p-0 h-auto min-h-0 focus:ring-0 focus:ring-offset-0 shadow-none"
          onClick={(e) => e.stopPropagation()}
        >
          <span className={cn("text-sm truncate", hasValue ? "text-foreground" : "text-muted-foreground/60")}>
            {display || placeholder}
          </span>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">(none)</SelectItem>
          {options.map((opt) => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  }

  return (
    <Popover open={open} onOpenChange={(next) => { if (next) setDraft(String(value ?? "")); if (!next && open) save(); setOpen(next); }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex items-center gap-1.5 w-full rounded px-1.5 py-0.5 text-left text-sm transition-colors",
            "border border-transparent hover:border-border hover:bg-muted/50",
            hasValue ? "text-foreground" : "text-muted-foreground/60",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <Icon className="h-3 w-3 shrink-0 text-muted-foreground/40" />
          <span className="truncate">{display || placeholder}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-48 p-2" align="start" onClick={(e) => e.stopPropagation()}>
        <Input
          type={columnType === "number" ? "number" : columnType === "date" ? "date" : "text"}
          defaultValue={value ?? ""}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } if (e.key === "Escape") { e.preventDefault(); setOpen(false); } }}
          className="h-8 text-sm"
          autoFocus
        />
      </PopoverContent>
    </Popover>
  );
}

export default function DemoWorklist() {
  const {
    jobs, officeSettings, flaggedJobIds, linkedGroups, commentCounts, isJobOverdue, dispatch,
  } = useDemoContext();

  const { customStatuses, customJobTypes, customOrderDestinations, customColumns } = officeSettings;

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [destinationFilter, setDestinationFilter] = useState("all");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  // Flag dialog
  const [flagDialogJobId, setFlagDialogJobId] = useState<string | null>(null);
  const [flagNote, setFlagNote] = useState("");
  // New job dialog
  const [jobDialogOpen, setJobDialogOpen] = useState(false);
  // Link mode
  const [linkMode, setLinkMode] = useState(false);
  const [selectedJobs, setSelectedJobs] = useState<string[]>([]);

  const linkedJobIds = useMemo(() => {
    const set = new Set<string>();
    for (const group of linkedGroups) {
      if (group.jobIds.length >= 2) {
        for (const id of group.jobIds) set.add(id);
      }
    }
    return set;
  }, [linkedGroups]);

  const handleSort = useCallback((column: string) => {
    if (sortBy === column) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortOrder("asc");
    }
  }, [sortBy]);

  const filteredJobs = useMemo(() => {
    return jobs
      .filter((job) => {
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const match =
            job.patientFirstName.toLowerCase().includes(q) ||
            job.patientLastName.toLowerCase().includes(q) ||
            job.orderId.toLowerCase().includes(q) ||
            (job.trayNumber || "").toLowerCase().includes(q) ||
            (job.phone || "").includes(q);
          if (!match) return false;
        }
        if (statusFilter !== "all" && job.status !== statusFilter) return false;
        if (typeFilter !== "all" && job.jobType !== typeFilter) return false;
        if (destinationFilter !== "all" && job.orderDestination !== destinationFilter) return false;
        return true;
      })
      .sort((a, b) => {
        let aVal: any, bVal: any;
        if (sortBy.startsWith("custom-")) {
          const colId = sortBy.replace("custom-", "");
          aVal = a.customColumnValues?.[colId] ?? "";
          bVal = b.customColumnValues?.[colId] ?? "";
        } else if (sortBy === "createdAt" || sortBy === "statusChangedAt") {
          aVal = a[sortBy];
          bVal = b[sortBy];
          return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
        } else {
          aVal = String((a as any)[sortBy] || "").toLowerCase();
          bVal = String((b as any)[sortBy] || "").toLowerCase();
        }
        if (typeof aVal === "string" && typeof bVal === "string") {
          return sortOrder === "asc" ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        return sortOrder === "asc" ? (aVal > bVal ? 1 : -1) : (aVal < bVal ? 1 : -1);
      });
  }, [jobs, searchQuery, statusFilter, typeFilter, destinationFilter, sortBy, sortOrder]);

  const hasFilters = statusFilter !== "all" || typeFilter !== "all" || destinationFilter !== "all";

  const SortIcon = ({ column }: { column: string }) => {
    if (sortBy !== column) return null;
    return sortOrder === "asc" ? <ChevronUp className="h-3 w-3 ml-0.5" /> : <ChevronDown className="h-3 w-3 ml-0.5" />;
  };

  const handleOpenJob = (job: DemoJob) => dispatch({ type: "SET_SELECTED_JOB", jobId: job.id });

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search patients"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 h-8 w-56 text-sm"
          />
        </div>

        <Button
          size="sm"
          className="h-8 text-xs"
          onClick={() => setJobDialogOpen(true)}
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          New Job
        </Button>

        {/* Link mode toggle */}
        <Button
          variant={linkMode ? "secondary" : "ghost"}
          size="sm"
          className="h-8 gap-1.5 text-xs"
          onClick={() => { if (linkMode) { setLinkMode(false); setSelectedJobs([]); } else { setLinkMode(true); setSelectedJobs([]); } }}
        >
          <Link2 className="h-3.5 w-3.5" />
          {linkMode ? "Cancel" : "Link Jobs"}
          {linkMode && selectedJobs.length > 0 && (
            <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground px-1">
              {selectedJobs.length}
            </span>
          )}
        </Button>
        {linkMode && (
          <>
            <div className="w-px h-4 bg-border" />
            <span className="text-xs text-muted-foreground">Select 2+ to link</span>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={selectedJobs.length < 2}
              onClick={() => { dispatch({ type: "LINK_JOBS", jobIds: selectedJobs }); setLinkMode(false); setSelectedJobs([]); }}
            >
              <Link2 className="mr-1.5 h-3.5 w-3.5" />
              Link{selectedJobs.length > 0 ? ` (${selectedJobs.length})` : ""}
            </Button>
          </>
        )}

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8 w-auto min-w-[130px] text-xs">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {customStatuses.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-8 w-auto min-w-[130px] text-xs">
            <SelectValue placeholder="All Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {customJobTypes.map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={destinationFilter} onValueChange={setDestinationFilter}>
          <SelectTrigger className="h-8 w-auto min-w-[130px] text-xs">
            <SelectValue placeholder="All Destinations" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Destinations</SelectItem>
            {customOrderDestinations.map((d) => <SelectItem key={d.id} value={d.id}>{d.label}</SelectItem>)}
          </SelectContent>
        </Select>

        {hasFilters && (
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
            onClick={() => { setStatusFilter("all"); setTypeFilter("all"); setDestinationFilter("all"); }}
          >
            <X className="h-3 w-3" /> Clear
          </button>
        )}

        <div className="ml-auto text-xs text-muted-foreground">
          {filteredJobs.length} job{filteredJobs.length !== 1 ? "s" : ""}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-border overflow-hidden">
        <Table className="text-[13px] [&_th]:h-9 [&_th]:px-3 [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-muted-foreground [&_td]:px-3 [&_td]:py-2.5">
          <TableHeader className="[&_tr]:border-b [&_tr]:border-border/60 [&_th]:bg-primary/[0.06] dark:[&_th]:bg-primary/[0.10]">
            <TableRow>
              <TableHead className="w-10 text-center" />
              <TableHead className="min-w-[160px] cursor-pointer select-none" onClick={() => handleSort("patientLastName")}>
                <span className="flex items-center">Patient <SortIcon column="patientLastName" /></span>
              </TableHead>
              <TableHead className="min-w-[120px] cursor-pointer select-none" onClick={() => handleSort("jobType")}>
                <span className="flex items-center">Job Type <SortIcon column="jobType" /></span>
              </TableHead>
              <TableHead className="min-w-[120px] cursor-pointer select-none" onClick={() => handleSort("status")}>
                <span className="flex items-center">Status <SortIcon column="status" /></span>
              </TableHead>
              <TableHead className="min-w-[120px] cursor-pointer select-none" onClick={() => handleSort("orderDestination")}>
                <span className="flex items-center">Destination <SortIcon column="orderDestination" /></span>
              </TableHead>
              {customColumns.filter((c) => c.active).map((col) => (
                <TableHead key={col.id} className="min-w-[96px] cursor-pointer select-none" onClick={() => handleSort(`custom-${col.id}`)}>
                  <span className="flex items-center">{col.name} <SortIcon column={`custom-${col.id}`} /></span>
                </TableHead>
              ))}
              <TableHead className="min-w-[104px] cursor-pointer select-none" onClick={() => handleSort("createdAt")}>
                <span className="flex items-center">Created <SortIcon column="createdAt" /></span>
              </TableHead>
              <TableHead className="w-12 text-center" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredJobs.map((job, index) => {
              const isFlagged = flaggedJobIds.has(job.id);
              const overdue = isJobOverdue(job);
              const statusStyle = getBadgeStyle(job.status, customStatuses, getDefaultStatusColor);
              const typeStyle = getBadgeStyle(job.jobType, customJobTypes, getDefaultJobTypeColor);
              const destStyle = getBadgeStyle(job.orderDestination, customOrderDestinations, (id) => {
                const label = customOrderDestinations.find((d) => d.id === id)?.label || toTitleCase(id);
                return getDefaultDestinationColor(label) || getDefaultDestinationColor(id);
              });

              return (
                <TableRow
                  key={job.id}
                  className={cn(
                    "cursor-pointer transition-colors border-b border-border/30",
                    linkMode && selectedJobs.includes(job.id)
                      ? "bg-primary/10 dark:bg-primary/15 border-l-[3px] border-l-primary"
                      : index % 2 === 0
                        ? "bg-card dark:bg-card hover:bg-primary/[0.03] dark:hover:bg-primary/[0.06]"
                        : "bg-primary/[0.02] dark:bg-primary/[0.04] hover:bg-primary/[0.05] dark:hover:bg-primary/[0.08]",
                  )}
                  onClick={() => {
                    if (linkMode) {
                      setSelectedJobs((prev) => prev.includes(job.id) ? prev.filter((id) => id !== job.id) : [...prev, job.id]);
                    } else {
                      handleOpenJob(job);
                    }
                  }}
                >
                  {/* Star */}
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0"
                      onClick={() => {
                        if (isFlagged) {
                          dispatch({ type: "TOGGLE_FLAG", jobId: job.id });
                        } else {
                          setFlagDialogJobId(job.id);
                          setFlagNote("");
                        }
                      }}
                    >
                      <Star className={cn("h-4 w-4", isFlagged ? "fill-yellow-500 text-yellow-500" : "text-muted-foreground")} />
                    </Button>
                  </TableCell>

                  {/* Patient */}
                  <TableCell>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-medium truncate">
                        {job.patientFirstName} {job.patientLastName}
                      </span>
                      {linkedJobIds.has(job.id) && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] cursor-pointer"
                          style={{ color: "hsl(var(--primary))" }}
                          title="Linked to other jobs"
                          onClick={(e) => { e.stopPropagation(); handleOpenJob(job); }}
                        >
                          <Link2 className="h-3 w-3" />
                        </span>
                      )}
                      {job.isRedoJob && (
                        <Badge className="text-[11px] px-1.5 py-0 h-5 border-0 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                          REDO
                        </Badge>
                      )}
                      {overdue && (
                        <Badge className="text-[11px] px-1.5 py-0 h-5 border-0 bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">
                          OVERDUE
                        </Badge>
                      )}
                    </div>
                  </TableCell>

                  {/* Job Type */}
                  <TableCell>
                    <Badge className="status-badge border-0 max-w-[130px] truncate" style={{ backgroundColor: typeStyle.background, color: typeStyle.text }}>
                      {getLabel(job.jobType, customJobTypes)}
                    </Badge>
                  </TableCell>

                  {/* Status (inline editable) */}
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Select
                      value={job.status}
                      onValueChange={(newStatus) => dispatch({ type: "UPDATE_JOB_STATUS", jobId: job.id, newStatus })}
                    >
                      <SelectTrigger className="w-auto border-none p-0 h-auto min-h-0 focus:ring-0 focus:ring-offset-0 shadow-none">
                        <Badge className="status-badge border-0 max-w-[136px] truncate" style={{ backgroundColor: statusStyle.background, color: statusStyle.text }}>
                          {getLabel(job.status, customStatuses)}
                        </Badge>
                      </SelectTrigger>
                      <SelectContent>
                        {customStatuses.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </TableCell>

                  {/* Destination */}
                  <TableCell>
                    <Badge className="status-badge border-0 max-w-[140px] truncate" style={{ backgroundColor: destStyle.background, color: destStyle.text }}>
                      {getLabel(job.orderDestination, customOrderDestinations)}
                    </Badge>
                  </TableCell>

                  {/* Custom columns */}
                  {customColumns.filter((c) => c.active).map((col) => (
                    <TableCell key={col.id} onClick={(e) => e.stopPropagation()}>
                      {col.editableInWorklist ? (
                        <EditableCell
                          value={job.customColumnValues?.[col.id]}
                          columnType={col.type}
                          options={col.options}
                          onSave={(v) => dispatch({ type: "UPDATE_CUSTOM_COLUMN", jobId: job.id, columnId: col.id, value: v })}
                        />
                      ) : (
                        <span className="text-sm text-muted-foreground truncate">
                          {job.customColumnValues?.[col.id] ?? "—"}
                        </span>
                      )}
                    </TableCell>
                  ))}

                  {/* Created */}
                  <TableCell className="text-muted-foreground leading-tight">
                    <div>{format(new Date(job.createdAt), "MMM d, yyyy")}</div>
                    <div className="text-xs">{format(new Date(job.createdAt), "h:mm a")}</div>
                  </TableCell>

                  {/* Comments */}
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 relative"
                      onClick={() => handleOpenJob(job)}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      {(commentCounts[job.id] || 0) > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] flex items-center justify-center rounded-full text-[10px] font-semibold px-1 bg-gray-400 dark:bg-gray-600 text-white">
                          {commentCounts[job.id]}
                        </span>
                      )}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {filteredJobs.length === 0 && (
              <TableRow>
                <TableCell colSpan={7 + customColumns.filter((c) => c.active).length} className="text-center py-12 text-muted-foreground">
                  {searchQuery || hasFilters ? "No jobs match your filters." : "No active jobs."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Flag dialog — requires a note */}
      <Dialog open={!!flagDialogJobId} onOpenChange={(open) => { if (!open) setFlagDialogJobId(null); }}>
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
            <Button variant="outline" onClick={() => setFlagDialogJobId(null)}>Cancel</Button>
            <Button
              disabled={!flagNote.trim()}
              onClick={() => {
                if (flagDialogJobId && flagNote.trim()) {
                  dispatch({ type: "TOGGLE_FLAG", jobId: flagDialogJobId, note: flagNote.trim() });
                  setFlagDialogJobId(null);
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

      {/* New Job dialog */}
      <DemoJobDialog open={jobDialogOpen} onOpenChange={setJobDialogOpen} />
    </div>
  );
}
