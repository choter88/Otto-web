// Mirrors: otto-job-tracker/client/src/components/lifecycle-track.tsx
import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  buildTrackStatuses,
  chooseVariant,
  CANCELLED_STATUS_ID,
  getStepIndex,
  isCancelled,
  type LifecycleVariant,
  progressFraction,
  type StatusItem,
} from "../demo-lifecycle";

interface LifecycleTrackProps {
  statuses: StatusItem[];
  currentStatusId: string;
  variant?: LifecycleVariant;
  hideLabel?: boolean;
  onStatusChange?: (newStatusId: string) => void;
  interactive?: boolean;
  size?: "compact" | "default";
  className?: string;
}

export default function DemoLifecycleTrack({
  statuses,
  currentStatusId,
  variant: forcedVariant,
  hideLabel = false,
  onStatusChange,
  interactive = true,
  size = "compact",
  className,
}: LifecycleTrackProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const track = useMemo(() => buildTrackStatuses(statuses), [statuses]);
  const variant = forcedVariant || chooseVariant(track);
  const stepIdx = getStepIndex(track, currentStatusId);
  const cancelled = isCancelled(currentStatusId);

  const currentLabel = cancelled
    ? "Cancelled"
    : track[stepIdx]?.label || currentStatusId || "—";

  const trackEl = variant === "meter"
    ? <MeterTrack pct={cancelled ? 0 : progressFraction(track, currentStatusId)} cancelled={cancelled} size={size} />
    : <SegmentsTrack track={track} stepIdx={stepIdx} cancelled={cancelled} size={size} />;

  const labelEl = !hideLabel && (
    <span
      className={cn(
        "text-[12px] font-medium leading-tight tracking-[-0.005em] truncate",
        cancelled ? "text-otto-ink-muted line-through" : "text-otto-ink dark:text-gray-200",
      )}
    >
      {currentLabel}
    </span>
  );

  const chevron = interactive && (
    <ChevronDown className="h-3 w-3 text-otto-ink-muted shrink-0" aria-hidden />
  );

  const body = (
    <div className={cn("flex flex-col gap-1 min-w-0", className)}>
      {trackEl}
      {!hideLabel && (
        <div className="flex items-center gap-1 min-w-0">
          {labelEl}
          {chevron}
        </div>
      )}
    </div>
  );

  if (!interactive || !onStatusChange) {
    return body;
  }

  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="min-w-0 max-w-full text-left rounded p-1 -m-1 hover:bg-otto-hairline/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Status: ${currentLabel}. Click to change.`}
          onClick={(e) => e.stopPropagation()}
        >
          {body}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="text-[10.5px] uppercase tracking-[0.10em] text-otto-ink-muted font-semibold py-2 px-3">
          Set status
        </DropdownMenuLabel>
        {track.map((s) => {
          const isCurrent = s.id === currentStatusId;
          const dotColor = s.color || "var(--otto-ink-muted)";
          return (
            <DropdownMenuItem
              key={s.id}
              onSelect={() => {
                onStatusChange(s.id);
                setMenuOpen(false);
              }}
              className={cn(isCurrent && "bg-[var(--otto-indigo-soft)] text-otto-indigo-strong")}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: dotColor }} aria-hidden />
              <span>{s.label}</span>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            onStatusChange(CANCELLED_STATUS_ID);
            setMenuOpen(false);
          }}
          className="text-red-600 focus:text-red-600"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-red-500" aria-hidden />
          Cancel job
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SegmentsTrack({
  track,
  stepIdx,
  cancelled,
  size,
}: {
  track: StatusItem[];
  stepIdx: number;
  cancelled: boolean;
  size: "compact" | "default";
}) {
  const segHeight = size === "compact" ? 6 : 8;
  return (
    <div className="flex gap-1 items-center" aria-hidden>
      {track.map((s, i) => {
        const state = cancelled
          ? "cancelled"
          : i < stepIdx
            ? "done"
            : i === stepIdx
              ? "now"
              : "future";
        return (
          <span
            key={s.id}
            className={cn(
              "rounded flex-1 max-w-[18px] min-w-[8px] transition-colors",
              state === "done" && "bg-gray-400 dark:bg-gray-500",
              state === "now" && "bg-otto-indigo",
              state === "future" && "bg-gray-200 dark:bg-gray-700",
              state === "cancelled" && "bg-gray-200/60 dark:bg-gray-700/60",
            )}
            style={{ height: `${segHeight}px` }}
            data-state={state}
          />
        );
      })}
    </div>
  );
}

function MeterTrack({
  pct,
  cancelled,
  size,
}: {
  pct: number;
  cancelled: boolean;
  size: "compact" | "default";
}) {
  const height = size === "compact" ? 5 : 6;
  return (
    <div
      className={cn(
        "w-full rounded-full overflow-hidden",
        cancelled ? "bg-gray-200/60 dark:bg-gray-700/60" : "bg-otto-paper",
      )}
      style={{ height: `${height}px`, minWidth: "60px" }}
      aria-hidden
    >
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{
          width: `${Math.max(0, Math.min(100, pct * 100))}%`,
          background: cancelled
            ? "var(--otto-ink-muted)"
            : "linear-gradient(90deg, var(--otto-indigo), var(--otto-emerald))",
        }}
      />
    </div>
  );
}
