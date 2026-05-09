import { useEffect, useMemo } from "react";
import { useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { CheckCircle2, Clock3, AlertTriangle, PackageOpen } from "lucide-react";
import { cn } from "@/lib/utils";

// Patient-facing tracking page — public, unauthenticated. The page is
// deliberately brand-neutral (Otto only, no office identity), and renders
// strictly the non-PHI fields returned by GET /api/track/:token.
//
// Layout, top-to-bottom:
//   1. Otto header
//   2. (optional) Delayed banner — surfaces when any job is currently in the
//      `delayed` side-state. Doesn't appear in the timeline as a step.
//   3. "Order status" subhead + brief "your glasses" phrase
//   4. Timeline card — single shared if all jobs agree, otherwise per-job
//   5. ETA chip (if set)
//   6. Note card (if set)

interface TimelineEntry {
  status: string;
  label: string;
  at: string;
}

interface TrackedJob {
  jobType: string;
  effectiveStatus: string;
  effectiveLabel: string;
  isVisibleStatus: boolean;
  isDelayed: boolean;
  delayedSince: string | null;
  statusChangedAt: string;
  history: TimelineEntry[];
}

interface TrackingPayload {
  orderSummary: { copy: string; parts: { jobType: string; count: number }[] };
  jobCount: number;
  sharedStatus: { id: string; label: string; isVisible: boolean } | null;
  anyDelayed: boolean;
  delayedSince: string | null;
  visibleStatuses: { id: string; label: string }[];
  eta: string | null;
  notes: string | null;
  jobs: TrackedJob[];
  lastUpdated: string;
}

export default function Track() {
  const [, params] = useRoute<{ token: string }>("/track/:token");
  const token = params?.token ?? "";

  const { data, isLoading, isError, error } = useQuery<TrackingPayload>({
    queryKey: ["/api/track", token],
    queryFn: async () => {
      const res = await fetch(`/api/track/${encodeURIComponent(token)}`);
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error || "Link not found");
      }
      return res.json();
    },
    enabled: token.length > 0,
    // Status doesn't move that fast — refresh every 5 minutes while the page
    // is open and on focus regain. Tighter polling burned cycles for nothing.
    refetchInterval: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  useEffect(() => {
    document.title = "Order tracking — Otto";
  }, []);

  return (
    <div className="min-h-screen bg-otto-paper text-otto-ink antialiased flex flex-col">
      <header className="px-6 py-5 flex items-center justify-center border-b border-otto-hairline">
        <div className="flex items-center gap-2">
          <div
            className="h-7 w-7 rounded-md grid place-items-center"
            style={{ backgroundColor: "var(--otto-indigo)", color: "white" }}
            aria-hidden
          >
            <PackageOpen className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight">Otto</span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-5 py-8 sm:py-10">
        {isLoading && <SkeletonState />}
        {isError && <ErrorState message={(error as Error)?.message} />}
        {data && <TrackingView data={data} />}
      </main>

      <footer className="px-6 py-5 text-center text-xs text-otto-ink-muted border-t border-otto-hairline">
        Powered by Otto. This page does not store any personal information.
      </footer>
    </div>
  );
}

function SkeletonState() {
  return (
    <div className="space-y-4 animate-pulse" data-testid="track-skeleton">
      <div className="h-6 w-1/2 bg-white/70 rounded" />
      <div className="h-48 bg-white/70 rounded-lg" />
    </div>
  );
}

function ErrorState({ message }: { message?: string }) {
  return (
    <div
      className="rounded-xl border border-otto-hairline bg-white px-6 py-10 text-center shadow-otto-sm"
      data-testid="track-error"
    >
      <div className="h-10 w-10 rounded-full bg-otto-indigo-soft mx-auto grid place-items-center text-otto-indigo">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h1 className="font-display text-xl font-semibold mt-4">Link no longer active</h1>
      <p className="text-sm text-otto-ink-muted mt-1.5">
        {message || "This tracking link isn't active anymore. Please reach out to your eye care provider for an update."}
      </p>
    </div>
  );
}

function TrackingView({ data }: { data: TrackingPayload }) {
  const lastUpdatedRelative = useMemo(() => {
    try {
      return formatDistanceToNow(new Date(data.lastUpdated), { addSuffix: true });
    } catch {
      return null;
    }
  }, [data.lastUpdated]);

  const eta = useMemo(() => {
    if (!data.eta) return null;
    try {
      return format(new Date(data.eta), "EEEE, MMMM d");
    } catch {
      return null;
    }
  }, [data.eta]);

  const showShared = data.sharedStatus !== null;

  return (
    <div className="space-y-5">
      {data.anyDelayed && <DelayedBanner since={data.delayedSince} jobCount={data.jobCount} />}

      <section data-testid="track-subhead">
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.10em] text-otto-ink-muted">
          Order status
        </div>
        <h1 className="font-display text-[22px] sm:text-[24px] font-semibold tracking-tight leading-snug mt-1">
          Tracking {data.orderSummary.copy}.
        </h1>
        {lastUpdatedRelative && (
          <p className="text-xs text-otto-ink-muted mt-1.5 inline-flex items-center gap-1.5">
            <Clock3 className="h-3 w-3" aria-hidden />
            Last updated {lastUpdatedRelative}
          </p>
        )}
      </section>

      {showShared && data.sharedStatus && (
        <SharedStatusCard
          status={data.sharedStatus}
          visibleStatuses={data.visibleStatuses}
        />
      )}

      {!showShared && (
        <PerJobTimelines visibleStatuses={data.visibleStatuses} jobs={data.jobs} />
      )}

      {eta && (
        <section
          className="rounded-xl border border-otto-hairline bg-white p-5 shadow-otto-sm"
          data-testid="track-eta"
        >
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.10em] text-otto-ink-muted">
            Estimated ready
          </div>
          <div className="font-display text-xl font-semibold mt-1.5">{eta}</div>
          <p className="text-xs text-otto-ink-muted mt-1.5">
            This date is an estimate and may shift. We'll keep this page updated.
          </p>
        </section>
      )}

      {data.notes && (
        <section
          className="rounded-xl border border-otto-hairline bg-white p-5 shadow-otto-sm"
          data-testid="track-notes"
        >
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.10em] text-otto-ink-muted">
            A note for you
          </div>
          <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-wrap">{data.notes}</p>
        </section>
      )}
    </div>
  );
}

function DelayedBanner({ since, jobCount }: { since: string | null; jobCount: number }) {
  const sinceRelative = useMemo(() => {
    if (!since) return null;
    try {
      return formatDistanceToNow(new Date(since), { addSuffix: true });
    } catch {
      return null;
    }
  }, [since]);

  return (
    <section
      className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 flex items-start gap-3"
      data-testid="track-delayed-banner"
    >
      <div className="h-8 w-8 rounded-full bg-amber-100 grid place-items-center text-amber-700 shrink-0">
        <AlertTriangle className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-display text-base font-semibold text-amber-900">
          {jobCount > 1 ? "Part of your order is delayed" : "Your order is delayed"}
        </div>
        <p className="text-sm text-amber-900/80 mt-0.5">
          We're working on it{sinceRelative ? ` — flagged ${sinceRelative}` : ""}. Check back here for updates.
        </p>
      </div>
    </section>
  );
}

function SharedStatusCard({
  status,
  visibleStatuses,
}: {
  status: { id: string; label: string; isVisible: boolean };
  visibleStatuses: TrackingPayload["visibleStatuses"];
}) {
  const headlineLabel = status.isVisible ? status.label : "Working on it";
  const idx = visibleStatuses.findIndex((s) => s.id === status.id);

  return (
    <section
      className="rounded-xl border border-otto-hairline bg-white p-5 sm:p-6 shadow-otto-sm"
      data-testid="track-shared-status"
    >
      <div className="font-display text-2xl font-semibold" data-testid="track-status-label">
        {headlineLabel}
      </div>

      <Timeline visibleStatuses={visibleStatuses} currentIdx={idx} isCurrentVisible={status.isVisible} />
    </section>
  );
}

function PerJobTimelines({
  visibleStatuses,
  jobs,
}: {
  visibleStatuses: TrackingPayload["visibleStatuses"];
  jobs: TrackedJob[];
}) {
  return (
    <section className="space-y-4" data-testid="track-per-job">
      {jobs.map((j, i) => {
        const idx = visibleStatuses.findIndex((s) => s.id === j.effectiveStatus);
        const headline = j.isVisibleStatus ? j.effectiveLabel : "Working on it";
        return (
          <div
            key={`${j.jobType}-${i}`}
            className="rounded-xl border border-otto-hairline bg-white p-5 shadow-otto-sm"
          >
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.10em] text-otto-ink-muted">
              {labelForJobType(j.jobType)}
            </div>
            <div className="font-display text-lg font-semibold mt-1">{headline}</div>
            <Timeline
              visibleStatuses={visibleStatuses}
              currentIdx={idx}
              isCurrentVisible={j.isVisibleStatus}
              compact
            />
          </div>
        );
      })}
    </section>
  );
}

function Timeline({
  visibleStatuses,
  currentIdx,
  isCurrentVisible,
  compact,
}: {
  visibleStatuses: TrackingPayload["visibleStatuses"];
  currentIdx: number;
  isCurrentVisible: boolean;
  compact?: boolean;
}) {
  return (
    <ol
      className={cn("space-y-3", compact ? "mt-4" : "mt-5")}
      data-testid="track-timeline"
    >
      {visibleStatuses.map((step, i) => {
        const isCurrent = i === currentIdx && isCurrentVisible;
        const isComplete = currentIdx >= 0 && i < currentIdx;
        const isPending = !isCurrent && !isComplete;
        return (
          <li key={step.id} className="flex items-center gap-3">
            <div
              className={cn(
                "rounded-full grid place-items-center shrink-0 ring-1",
                compact ? "h-5 w-5" : "h-6 w-6",
                isComplete && "bg-otto-indigo text-white ring-otto-indigo",
                isCurrent && "bg-white text-otto-indigo ring-otto-indigo ring-2",
                isPending && "bg-otto-paper text-otto-ink-muted ring-otto-hairline",
              )}
              aria-hidden
            >
              {isComplete && <CheckCircle2 className={cn(compact ? "h-3 w-3" : "h-3.5 w-3.5")} />}
            </div>
            <span
              className={cn(
                "text-sm",
                isCurrent && "font-semibold text-otto-ink",
                isComplete && "text-otto-ink",
                isPending && "text-otto-ink-muted",
              )}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function labelForJobType(id: string): string {
  switch (id) {
    case "glasses": return "Glasses";
    case "sunglasses": return "Sunglasses";
    case "contacts": return "Contacts";
    case "prescription": return "Prescription";
    default:
      return id
        .replace(/_/g, " ")
        .split(" ")
        .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : ""))
        .join(" ");
  }
}
