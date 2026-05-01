// Mirrors: otto-job-tracker/client/src/components/jobs-table.tsx
import { useState, useMemo, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Search,
  Plus,
  Upload,
  ChevronUp,
  ChevronDown,
  Star,
  Link2,
  X,
  Type,
  Hash,
  CalendarDays,
  List,
  AlertTriangle,
  CheckSquare,
  Columns3,
  MessageSquare,
  EllipsisVertical,
} from "lucide-react";
import DemoJobDialog from "./demo-job-dialog";
import DemoLifecycleTrack from "./demo-lifecycle-track";
import DemoPageHead, { SubAccent, SubDanger, SubDot } from "./demo-page-head";
import { format } from "date-fns";
import {
  getColorForBadge,
  getDefaultJobTypeColor,
  getDefaultDestinationColor,
} from "@/lib/default-colors";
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

const COLUMN_TYPE_ICON = {
  text: Type,
  number: Hash,
  date: CalendarDays,
  select: List,
} as const;

const COLUMN_TYPE_PLACEHOLDER: Record<string, string> = {
  text: "Add text...",
  number: "0",
  date: "Select date...",
  select: "Select...",
};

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

  const placeholder = COLUMN_TYPE_PLACEHOLDER[columnType] || "Add text...";
  const Icon = COLUMN_TYPE_ICON[columnType as keyof typeof COLUMN_TYPE_ICON] || Type;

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
          <span className={cn("text-sm truncate", hasValue ? "text-otto-ink dark:text-gray-200" : "text-otto-ink-muted/60")}>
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
            "border border-transparent hover:border-otto-hairline hover:bg-otto-hairline/30",
            hasValue ? "text-otto-ink dark:text-gray-200" : "text-otto-ink-muted/60",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <Icon className="h-3 w-3 shrink-0 text-otto-ink-muted/40" />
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
  const [tabFilter, setTabFilter] = useState<"all" | "active" | "redos">("all");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [jobDialogOpen, setJobDialogOpen] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [selectedJobs, setSelectedJobs] = useState<string[]>([]);
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>({});

  const isColumnVisible = useCallback((key: string) => columnVisibility[key] !== false, [columnVisibility]);
  const toggleColumnVisibility = useCallback((key: string) => {
    setColumnVisibility((prev) => ({ ...prev, [key]: prev[key] === false }));
  }, []);

  const linkedJobIds = useMemo(() => {
    const set = new Set<string>();
    for (const group of linkedGroups) {
      if (group.jobIds.length >= 2) for (const id of group.jobIds) set.add(id);
    }
    return set;
  }, [linkedGroups]);

  // Patient -> count map for "+N" group hint in the patient cell.
  const patientJobCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const j of jobs) {
      const key = `${(j.patientFirstName || "").trim()} ${(j.patientLastName || "").trim()}`.toLowerCase();
      m.set(key, (m.get(key) || 0) + 1);
    }
    return m;
  }, [jobs]);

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
        if (tabFilter === "active" && (job.status === "completed" || job.status === "cancelled")) return false;
        if (tabFilter === "redos" && !job.isRedoJob) return false;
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
  }, [jobs, searchQuery, statusFilter, typeFilter, destinationFilter, tabFilter, sortBy, sortOrder]);

  const overdueCount = useMemo(() => jobs.filter((j) => isJobOverdue(j)).length, [jobs, isJobOverdue]);
  const readyForPickupCount = useMemo(() => jobs.filter((j) => j.status === "ready_for_pickup").length, [jobs]);

  const hasFilters = statusFilter !== "all" || typeFilter !== "all" || destinationFilter !== "all";

  const SortIcon = ({ column }: { column: string }) => {
    if (sortBy !== column) return null;
    return sortOrder === "asc" ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />;
  };

  const handleOpenJob = (job: DemoJob, detailTab?: string) =>
    dispatch({ type: "SET_SELECTED_JOB", jobId: job.id, detailTab });

  return (
    <div>
      {/* Page head — sub-line counts + actions */}
      <DemoPageHead
        sub={
          <>
            <span>{filteredJobs.length} of {jobs.length} jobs</span>
            {overdueCount > 0 && (
              <>
                <SubDot />
                <button
                  type="button"
                  onClick={() => dispatch({ type: "SET_ACTIVE_TAB", tab: "overdue" })}
                  className="hover:underline underline-offset-2"
                >
                  <SubDanger>{overdueCount} overdue</SubDanger>
                </button>
              </>
            )}
            {readyForPickupCount > 0 && (
              <>
                <SubDot />
                <button
                  type="button"
                  onClick={() => setStatusFilter("ready_for_pickup")}
                  className="hover:underline underline-offset-2"
                >
                  <SubAccent>{readyForPickupCount} ready for pickup</SubAccent>
                </button>
              </>
            )}
          </>
        }
        actions={
          <>
            <Button variant="outline" size="sm" className="h-8">
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              Import
            </Button>
            <Button
              size="sm"
              className="h-8 bg-otto-indigo hover:bg-otto-indigo-strong text-white"
              onClick={() => setJobDialogOpen(true)}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Job
            </Button>
          </>
        }
      />

      {/* Toolbar — single row */}
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <div className="relative flex-1 max-w-[320px] min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-[14px] w-[14px] text-otto-ink-muted pointer-events-none" />
          <Input
            placeholder="Search patients, phone…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-8 h-9 bg-otto-paper border-0 rounded-lg text-[13px] focus-visible:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded grid place-items-center text-otto-ink-muted hover:text-otto-ink hover:bg-otto-hairline"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* All / Active / Redos toggle */}
        <div className="inline-flex bg-otto-paper rounded-lg p-[3px] gap-px">
          {([
            { id: "all", label: "All" },
            { id: "active", label: "Active" },
            { id: "redos", label: "Redos" },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTabFilter(t.id)}
              className={cn(
                "h-7 w-[64px] rounded-md text-[12.5px] font-medium transition-colors",
                tabFilter === t.id
                  ? "bg-white dark:bg-gray-900 text-otto-ink dark:text-gray-100 shadow-otto-sm"
                  : "text-otto-ink-muted hover:text-otto-ink",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="w-px h-5 bg-otto-hairline" />

        {/* Filter pills */}
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger
            className={cn(
              "h-[30px] w-[140px] gap-1.5 px-3 border-0 rounded-lg text-[12.5px] font-medium shadow-none focus:ring-0",
              statusFilter !== "all" ? "bg-[var(--otto-indigo-soft)] text-otto-indigo-strong" : "bg-transparent text-otto-ink hover:bg-otto-hairline/60",
            )}
          >
            <span className="truncate">
              {statusFilter === "all" ? "Status" : (customStatuses.find((s) => s.id === statusFilter)?.label || "Status")}
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {customStatuses.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger
            className={cn(
              "h-[30px] w-[130px] gap-1.5 px-3 border-0 rounded-lg text-[12.5px] font-medium shadow-none focus:ring-0",
              typeFilter !== "all" ? "bg-[var(--otto-indigo-soft)] text-otto-indigo-strong" : "bg-transparent text-otto-ink hover:bg-otto-hairline/60",
            )}
          >
            <span className="truncate">
              {typeFilter === "all" ? "Type" : (customJobTypes.find((t) => t.id === typeFilter)?.label || "Type")}
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {customJobTypes.map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={destinationFilter} onValueChange={setDestinationFilter}>
          <SelectTrigger
            className={cn(
              "h-[30px] w-[140px] gap-1.5 px-3 border-0 rounded-lg text-[12.5px] font-medium shadow-none focus:ring-0",
              destinationFilter !== "all" ? "bg-[var(--otto-indigo-soft)] text-otto-indigo-strong" : "bg-transparent text-otto-ink hover:bg-otto-hairline/60",
            )}
          >
            <span className="truncate">
              {destinationFilter === "all" ? "Lab" : (customOrderDestinations.find((d) => d.id === destinationFilter)?.label || "Lab")}
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All labs</SelectItem>
            {customOrderDestinations.map((d) => <SelectItem key={d.id} value={d.id}>{d.label}</SelectItem>)}
          </SelectContent>
        </Select>

        {hasFilters && (
          <button
            type="button"
            className="text-[12px] text-otto-ink-muted hover:text-otto-ink flex items-center gap-1"
            onClick={() => { setStatusFilter("all"); setTypeFilter("all"); setDestinationFilter("all"); }}
          >
            <X className="h-3 w-3" /> Clear
          </button>
        )}

        <div className="flex-1" />

        <Button
          variant={linkMode ? "secondary" : "ghost"}
          size="sm"
          className="h-[30px] w-[100px] px-3 gap-1.5 text-[12.5px] justify-center"
          onClick={() => { if (linkMode) { setLinkMode(false); setSelectedJobs([]); } else { setLinkMode(true); setSelectedJobs([]); } }}
        >
          <Link2 className="h-3.5 w-3.5" />
          {linkMode ? "Cancel" : "Link"}
          {linkMode && selectedJobs.length > 0 && (
            <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-otto-indigo text-[10px] text-white px-1">
              {selectedJobs.length}
            </span>
          )}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-[30px] w-[110px] px-3 gap-1.5 text-[12.5px] justify-center">
              <Columns3 className="h-3.5 w-3.5" />
              Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuCheckboxItem checked={isColumnVisible('jobType')} onCheckedChange={() => toggleColumnVisibility('jobType')} onSelect={(e) => e.preventDefault()}>
              Job Type
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={isColumnVisible('status')} onCheckedChange={() => toggleColumnVisibility('status')} onSelect={(e) => e.preventDefault()}>
              Status
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={isColumnVisible('destination')} onCheckedChange={() => toggleColumnVisibility('destination')} onSelect={(e) => e.preventDefault()}>
              Lab
            </DropdownMenuCheckboxItem>
            {customColumns.filter((c) => c.active).map((col) => (
              <DropdownMenuCheckboxItem
                key={col.id}
                checked={isColumnVisible(col.id)}
                onCheckedChange={() => toggleColumnVisibility(col.id)}
                onSelect={(e) => e.preventDefault()}
              >
                {col.name}
              </DropdownMenuCheckboxItem>
            ))}
            <DropdownMenuCheckboxItem checked={isColumnVisible('createdAt')} onCheckedChange={() => toggleColumnVisibility('createdAt')} onSelect={(e) => e.preventDefault()}>
              Created
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={isColumnVisible('statusChangedAt')} onCheckedChange={() => toggleColumnVisibility('statusChangedAt')} onSelect={(e) => e.preventDefault()}>
              Last Updated
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Floating bulk-action bar */}
      {linkMode && selectedJobs.length > 0 && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-12 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full bg-otto-ink text-white text-[12.5px] shadow-otto-lg">
          <span className="whitespace-nowrap">
            <strong className="font-semibold">{selectedJobs.length}</strong> selected
          </span>
          <span className="w-px h-5 bg-white/20 mx-1" />
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs bg-white/10 border-white/20 text-white hover:bg-white/20"
            disabled={selectedJobs.length < 2}
            onClick={() => { dispatch({ type: "LINK_JOBS", jobIds: selectedJobs }); setLinkMode(false); setSelectedJobs([]); }}
          >
            <Link2 className="mr-1.5 h-3.5 w-3.5" />
            Link
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-white/70 hover:text-white hover:bg-white/10"
            onClick={() => { setLinkMode(false); setSelectedJobs([]); }}
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </Button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white dark:bg-gray-900 rounded-lg border border-otto-hairline overflow-hidden">
        <Table className="text-[13px] [&_th]:h-[34px] [&_th]:px-[14px] [&_th]:text-[10.5px] [&_th]:font-medium [&_th]:uppercase [&_th]:tracking-[0.10em] [&_th]:text-otto-ink-muted [&_td]:px-[14px] [&_td]:py-2 [&_td]:h-[52px] [&_td]:max-h-[52px] [&_td]:align-middle [&_td]:overflow-hidden">
          <TableHeader className="[&_tr]:border-b [&_tr]:border-otto-hairline [&_th]:bg-white dark:[&_th]:bg-gray-900">
            <TableRow>
              <TableHead className="cursor-pointer hover:text-otto-ink min-w-[180px]" onClick={() => handleSort("patientLastName")}>
                <div className="flex items-center gap-1">Patient <SortIcon column="patientLastName" /></div>
              </TableHead>
              {isColumnVisible('jobType') && (
                <TableHead className="cursor-pointer hover:text-otto-ink min-w-[120px]" onClick={() => handleSort("jobType")}>
                  <div className="flex items-center gap-1">Job Type <SortIcon column="jobType" /></div>
                </TableHead>
              )}
              {isColumnVisible('status') && (
                <TableHead className="cursor-pointer hover:text-otto-ink min-w-[180px]" onClick={() => handleSort("status")}>
                  <div className="flex items-center gap-1">Status <SortIcon column="status" /></div>
                </TableHead>
              )}
              {isColumnVisible('destination') && (
                <TableHead className="cursor-pointer hover:text-otto-ink min-w-[120px]" onClick={() => handleSort("orderDestination")}>
                  <div className="flex items-center gap-1">Lab <SortIcon column="orderDestination" /></div>
                </TableHead>
              )}
              {customColumns.filter((c) => c.active && isColumnVisible(c.id)).map((col) => (
                <TableHead key={col.id} className="cursor-pointer hover:text-otto-ink min-w-[96px]" onClick={() => handleSort(`custom-${col.id}`)}>
                  <span className="truncate block">{col.name}</span>
                </TableHead>
              ))}
              {isColumnVisible('createdAt') && (
                <TableHead className="cursor-pointer hover:text-otto-ink min-w-[104px]" onClick={() => handleSort("createdAt")}>
                  <div className="flex items-center gap-1">Created <SortIcon column="createdAt" /></div>
                </TableHead>
              )}
              {isColumnVisible('statusChangedAt') && (
                <TableHead className="cursor-pointer hover:text-otto-ink min-w-[116px]" onClick={() => handleSort("statusChangedAt")}>
                  <div className="flex items-center gap-1">Last Updated <SortIcon column="statusChangedAt" /></div>
                </TableHead>
              )}
              <TableHead className="w-[88px] text-center">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredJobs.map((job) => {
              const key = `${(job.patientFirstName || "").trim()} ${(job.patientLastName || "").trim()}`.toLowerCase();
              const groupCount = patientJobCounts.get(key) || 0;
              const isStarred = flaggedJobIds.has(job.id);
              const isLinked = linkedJobIds.has(job.id);
              const hasGroup = !isLinked && groupCount > 1;
              const overdue = isJobOverdue(job);
              const showStatusRow = overdue || isStarred || hasGroup;
              const typeStyle = getBadgeStyle(job.jobType, customJobTypes, getDefaultJobTypeColor);
              const destStyle = getBadgeStyle(job.orderDestination, customOrderDestinations, (id) => {
                const label = customOrderDestinations.find((d) => d.id === id)?.label || toTitleCase(id);
                return getDefaultDestinationColor(label) || getDefaultDestinationColor(id);
              });

              return (
                <TableRow
                  key={job.id}
                  className={cn(
                    "cursor-pointer transition-colors border-b border-otto-hairline/60 last:border-b-0",
                    linkMode && selectedJobs.includes(job.id)
                      ? "bg-[var(--otto-indigo-soft)] hover:bg-[var(--otto-indigo-soft)]"
                      : "bg-white dark:bg-gray-900 hover:bg-otto-paper",
                    linkMode && "[&_td_*]:pointer-events-none [&_td_*]:select-none",
                  )}
                  onClick={() => {
                    if (linkMode) {
                      setSelectedJobs((prev) => prev.includes(job.id) ? prev.filter((id) => id !== job.id) : [...prev, job.id]);
                    } else {
                      handleOpenJob(job);
                    }
                  }}
                >
                  {/* Patient — two-row treatment */}
                  <TableCell className="text-left">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-otto-ink dark:text-gray-100 truncate min-w-0" title={`${job.patientFirstName} ${job.patientLastName}`}>
                          {job.patientFirstName} {job.patientLastName}
                        </span>
                        {isLinked && (
                          <button
                            type="button"
                            className="shrink-0 inline-flex items-center text-otto-indigo-strong hover:text-otto-indigo"
                            title="Manually linked to other jobs"
                            onClick={(e) => { e.stopPropagation(); handleOpenJob(job, "related"); }}
                            aria-label="Linked"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {job.isRedoJob && (
                          <span className="shrink-0 text-[11px] text-otto-ink-muted italic" title="Redo of an earlier job">
                            Redo
                          </span>
                        )}
                      </div>
                      {showStatusRow && (
                        <div className="flex items-center gap-2 text-[10.5px] leading-none">
                          {overdue && (
                            <AlertTriangle className="shrink-0 h-3.5 w-3.5 text-red-500" aria-label="Overdue" />
                          )}
                          {isStarred && (
                            <Star className="shrink-0 h-3.5 w-3.5 text-amber-500 fill-amber-500" aria-label="Starred" />
                          )}
                          {hasGroup && (
                            <button
                              type="button"
                              className="shrink-0 inline-flex items-center gap-0.5 text-otto-ink-muted hover:text-otto-indigo-strong"
                              title={`${groupCount - 1} other job${groupCount > 2 ? "s" : ""} for this patient`}
                              onClick={(e) => { e.stopPropagation(); handleOpenJob(job, "related"); }}
                            >
                              <Link2 className="h-3 w-3" />
                              +{groupCount - 1}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </TableCell>

                  {isColumnVisible('jobType') && (
                    <TableCell>
                      <Badge className="status-badge border-0 max-w-[130px] truncate" style={{ backgroundColor: typeStyle.background, color: typeStyle.text }}>
                        {getLabel(job.jobType, customJobTypes)}
                      </Badge>
                    </TableCell>
                  )}

                  {isColumnVisible('status') && (
                    <TableCell onClick={(e) => e.stopPropagation()} className="min-w-[180px] max-w-[260px]">
                      <DemoLifecycleTrack
                        statuses={customStatuses}
                        currentStatusId={job.status}
                        onStatusChange={(newStatus) => dispatch({ type: "UPDATE_JOB_STATUS", jobId: job.id, newStatus })}
                        size="compact"
                      />
                    </TableCell>
                  )}

                  {isColumnVisible('destination') && (
                    <TableCell>
                      <Badge className="status-badge border-0 max-w-[140px] truncate" style={{ backgroundColor: destStyle.background, color: destStyle.text }}>
                        {getLabel(job.orderDestination, customOrderDestinations)}
                      </Badge>
                    </TableCell>
                  )}

                  {customColumns.filter((c) => c.active && isColumnVisible(c.id)).map((col) => (
                    <TableCell key={col.id} onClick={(e) => e.stopPropagation()} className="max-w-[140px]">
                      {col.editableInWorklist ? (
                        <EditableCell
                          value={job.customColumnValues?.[col.id]}
                          columnType={col.type}
                          options={col.options}
                          onSave={(v) => dispatch({ type: "UPDATE_CUSTOM_COLUMN", jobId: job.id, columnId: col.id, value: v })}
                        />
                      ) : (
                        <span className="text-sm text-otto-ink-muted truncate">
                          {job.customColumnValues?.[col.id] ?? "—"}
                        </span>
                      )}
                    </TableCell>
                  ))}

                  {isColumnVisible('createdAt') && (
                    <TableCell className="text-otto-ink-muted leading-tight">
                      <div className="whitespace-nowrap">{format(new Date(job.createdAt), "MMM d, yyyy")}</div>
                      <div className="text-xs whitespace-nowrap">{format(new Date(job.createdAt), "h:mm a")}</div>
                    </TableCell>
                  )}
                  {isColumnVisible('statusChangedAt') && (
                    <TableCell className="text-otto-ink-muted leading-tight">
                      <div className="whitespace-nowrap">{format(new Date(job.statusChangedAt || job.createdAt), "MMM d, yyyy")}</div>
                      <div className="text-xs whitespace-nowrap">{format(new Date(job.statusChangedAt || job.createdAt), "h:mm a")}</div>
                    </TableCell>
                  )}
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 relative"
                        onClick={() => handleOpenJob(job, "comments")}
                        aria-label="View comments"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        {(commentCounts[job.id] || 0) > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] flex items-center justify-center rounded-full text-[10px] font-semibold px-1 bg-gray-400 dark:bg-gray-600 text-white">
                            {commentCounts[job.id]}
                          </span>
                        )}
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="More actions">
                            <EllipsisVertical className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => handleOpenJob(job, "overview")}>
                            View details
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => handleOpenJob(job, "comments")}>
                            Comments
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => {
                              if (flaggedJobIds.has(job.id)) {
                                dispatch({ type: "TOGGLE_FLAG", jobId: job.id });
                              } else {
                                handleOpenJob(job, "overview");
                              }
                            }}
                          >
                            {flaggedJobIds.has(job.id) ? "Remove star" : "Star"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {filteredJobs.length === 0 && (
              <TableRow>
                <TableCell colSpan={99} className="text-center py-12 text-otto-ink-muted">
                  {searchQuery || hasFilters ? "No jobs match your filters." : "No active jobs."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <DemoJobDialog open={jobDialogOpen} onOpenChange={setJobDialogOpen} />
    </div>
  );
}
