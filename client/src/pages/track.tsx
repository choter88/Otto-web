import { useEffect, useMemo } from "react";
import { useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import {
  AlertTriangle,
  Check,
  Clock3,
  PackageOpen,
  Send,
  Cog,
  PackageCheck,
  Sparkles,
  Glasses,
  Eye,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Patient-facing tracking page — public, unauthenticated. Designed to feel
// like a real carrier tracking page (UPS / FedEx / USPS): hero with the
// current status answered in one glance, prominent ETA, then a timeline
// with timestamps for every step the patient can see. No PHI, no office
// identity — Otto branding only.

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
  latestVisibleStatus: string | null;
  latestVisibleLabel: string | null;
  isDelayed: boolean;
  delayedSince: string | null;
  statusChangedAt: string;
  history: TimelineEntry[];
}

interface NoteEntry {
  id: string;
  content: string;
  createdAt: string;
}

interface TrackingPayload {
  orderSummary: { copy: string; parts: { jobType: string; count: number }[] };
  jobCount: number;
  sharedStatus: {
    id: string;
    label: string;
    isVisible: boolean;
    latestVisibleStatus: string | null;
    latestVisibleLabel: string | null;
  } | null;
  anyDelayed: boolean;
  delayedSince: string | null;
  visibleStatuses: { id: string; label: string }[];
  eta: string | null;
  // Legacy single-string fallback used by tracking links created
  // before timestamped notes shipped. Newer links populate
  // `noteEntries` instead and leave this null.
  notes: string | null;
  noteEntries?: NoteEntry[];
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
    refetchInterval: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  useEffect(() => {
    document.title = "Order tracking — Otto";
  }, []);

  return (
    <div className="min-h-screen bg-otto-paper text-otto-ink antialiased flex flex-col">
      <Header />
      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-6 sm:py-10">
        {isLoading && <SkeletonState />}
        {isError && <ErrorState message={(error as Error)?.message} />}
        {data && <TrackingView data={data} />}
      </main>
      <Footer />
    </div>
  );
}

function Header() {
  return (
    <header className="px-6 py-4 flex items-center justify-center border-b border-otto-hairline bg-white">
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
  );
}

function Footer() {
  return (
    <footer className="px-6 py-5 text-center text-[11px] text-otto-ink-muted border-t border-otto-hairline">
      Powered by Otto · This page does not store any personal information.
    </footer>
  );
}

function SkeletonState() {
  return (
    <div className="space-y-4 animate-pulse" data-testid="track-skeleton">
      <div className="h-44 bg-white rounded-2xl shadow-otto-sm" />
      <div className="h-72 bg-white rounded-2xl shadow-otto-sm" />
    </div>
  );
}

function ErrorState({ message }: { message?: string }) {
  return (
    <div
      className="rounded-2xl border border-otto-hairline bg-white px-6 py-12 text-center shadow-otto-sm"
      data-testid="track-error"
    >
      <div className="h-12 w-12 rounded-full bg-otto-indigo-soft mx-auto grid place-items-center text-otto-indigo">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h1 className="font-display text-xl font-semibold mt-4">Link no longer active</h1>
      <p className="text-sm text-otto-ink-muted mt-2 max-w-sm mx-auto leading-relaxed">
        {message || "This tracking link isn't active anymore. Please reach out to your eye care provider for an update."}
      </p>
    </div>
  );
}

function TrackingView({ data }: { data: TrackingPayload }) {
  const eta = useMemo(() => {
    if (!data.eta) return null;
    try {
      return new Date(data.eta);
    } catch {
      return null;
    }
  }, [data.eta]);

  const lastUpdatedRelative = useMemo(() => {
    try {
      return formatDistanceToNow(new Date(data.lastUpdated), { addSuffix: true });
    } catch {
      return null;
    }
  }, [data.lastUpdated]);

  // Multi-job links always render per-job — even when every job is at
  // the same stage. Collapsing two linked items into one shared
  // timeline hid the fact that the patient has multiple things in
  // flight, so they couldn't see progress on each item independently
  // when both were at the same step. Single-job links keep the
  // simpler combined hero + timeline.
  const showShared = data.sharedStatus !== null && data.jobCount === 1;

  return (
    <div className="space-y-4">
      {data.anyDelayed && (
        <DelayedBanner since={data.delayedSince} jobCount={data.jobCount} />
      )}

      {showShared && data.sharedStatus && (
        <Hero
          orderCopy={data.orderSummary.copy}
          statusId={data.sharedStatus.latestVisibleStatus ?? data.sharedStatus.id}
          headline={pickHeroHeadline(data.sharedStatus, data.anyDelayed)}
          eta={eta}
          lastUpdatedRelative={lastUpdatedRelative}
          isDelayed={data.anyDelayed}
        />
      )}

      {showShared && data.sharedStatus && (
        <ProgressTimeline
          visibleStatuses={data.visibleStatuses}
          currentStatusId={data.sharedStatus.latestVisibleStatus}
          history={data.jobs[0]?.history ?? []}
        />
      )}

      {!showShared && (
        <PerJobView
          orderCopy={data.orderSummary.copy}
          eta={eta}
          lastUpdatedRelative={lastUpdatedRelative}
          visibleStatuses={data.visibleStatuses}
          jobs={data.jobs}
          anyDelayed={data.anyDelayed}
        />
      )}

      {/* Notes timeline. New tracking links use the timestamped
          `noteEntries` array; legacy links fall back to the single
          `notes` string. Each entry gets its own card so the patient
          sees an update log, not a single overwritten message. */}
      {Array.isArray(data.noteEntries) && data.noteEntries.length > 0 ? (
        <NotesTimeline entries={data.noteEntries} />
      ) : data.notes ? (
        <NoteCard text={data.notes} />
      ) : null}
    </div>
  );
}

function pickHeroHeadline(
  s: TrackingPayload["sharedStatus"],
  anyDelayed: boolean,
): string {
  if (!s) return "Working on it";
  // When the actual current status is one the patient can see, use it.
  if (s.isVisible) return s.label;
  // When the actual current status is hidden by the office (e.g.
  // Quality Check), fall back to the most recent visible step the order
  // reached so the patient sees an honest timeline anchor.
  if (s.latestVisibleLabel) return s.latestVisibleLabel;
  // Nothing visible reached yet. Don't say "Quality Check"; say something
  // generic. The delayed banner above the hero already covers the delayed
  // case.
  return anyDelayed ? "Working on it" : "We've received your order";
}

// Map status IDs to a representative icon for the hero. Standard IDs get
// purpose-built icons; office-custom IDs fall back to the package icon so
// they always render with *something*.
function HeroIcon({ statusId, large }: { statusId: string; large?: boolean }) {
  const cls = large ? "h-7 w-7" : "h-5 w-5";
  switch (statusId) {
    case "ordered":
      return <Send className={cls} />;
    case "in_progress":
      return <Cog className={cls} />;
    case "quality_check":
      return <Eye className={cls} />;
    case "ready_for_pickup":
      return <Sparkles className={cls} />;
    case "completed":
      return <PackageCheck className={cls} />;
    case "delayed":
      return <AlertTriangle className={cls} />;
    case "cancelled":
      return <ShieldCheck className={cls} />;
    case "job_created":
      return <Glasses className={cls} />;
    default:
      return <PackageOpen className={cls} />;
  }
}

function Hero({
  orderCopy,
  statusId,
  headline,
  eta,
  lastUpdatedRelative,
  isDelayed,
}: {
  orderCopy: string;
  statusId: string;
  headline: string;
  eta: Date | null;
  lastUpdatedRelative: string | null;
  isDelayed: boolean;
}) {
  return (
    <section
      className="rounded-2xl bg-white border border-otto-hairline shadow-otto-sm overflow-hidden"
      data-testid="track-hero"
    >
      <div className="px-5 sm:px-7 pt-6 pb-6 sm:pt-8 sm:pb-7">
        <div
          className={cn(
            "h-14 w-14 rounded-2xl grid place-items-center mb-4",
            isDelayed
              ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
              : "bg-otto-indigo text-white",
          )}
          aria-hidden
        >
          <HeroIcon statusId={statusId} large />
        </div>
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-otto-ink-muted">
          Order status
        </div>
        <h1
          className="font-display text-[28px] sm:text-[32px] font-semibold tracking-tight leading-tight mt-1"
          data-testid="track-headline"
        >
          {headline}
        </h1>
        <p className="text-sm text-otto-ink-muted mt-1.5">
          Tracking {orderCopy}
        </p>
      </div>

      {(eta || lastUpdatedRelative) && (
        <div className="border-t border-otto-hairline px-5 sm:px-7 py-3 flex items-center gap-4 flex-wrap bg-otto-paper/60">
          {eta && (
            <div className="flex items-center gap-2" data-testid="track-eta">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.10em] text-otto-ink-muted">
                Estimated ready
              </span>
              <span className="font-display text-sm font-semibold text-otto-ink">
                {format(eta, "EEEE, MMM d")}
              </span>
            </div>
          )}
          {lastUpdatedRelative && (
            <div className="flex items-center gap-1.5 ml-auto text-xs text-otto-ink-muted">
              <Clock3 className="h-3 w-3" aria-hidden />
              Updated {lastUpdatedRelative}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ProgressTimeline({
  visibleStatuses,
  currentStatusId,
  history,
}: {
  visibleStatuses: TrackingPayload["visibleStatuses"];
  currentStatusId: string | null;
  history: TimelineEntry[];
}) {
  // Map the patient-visible status IDs to their reached-at timestamp (if
  // any). History entries are filtered to visible statuses upstream, so
  // we can index by status id directly.
  const reachedAt = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of history) m.set(h.status, h.at);
    return m;
  }, [history]);

  const currentIdx = currentStatusId
    ? visibleStatuses.findIndex((s) => s.id === currentStatusId)
    : -1;

  return (
    <section
      className="rounded-2xl bg-white border border-otto-hairline shadow-otto-sm px-5 sm:px-7 py-6"
      data-testid="track-timeline"
    >
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-otto-ink-muted mb-4">
        Progress
      </div>
      <ol className="relative">
        {visibleStatuses.map((step, i) => {
          const isCurrent = i === currentIdx;
          const isComplete = currentIdx >= 0 && i < currentIdx;
          const isPending = !isCurrent && !isComplete;
          const ts = reachedAt.get(step.id);
          const isLast = i === visibleStatuses.length - 1;

          return (
            <li key={step.id} className="relative pl-10 pb-5 last:pb-0">
              {/* Connector line (skipped for the last step). */}
              {!isLast && (
                <span
                  className={cn(
                    "absolute left-[15px] top-7 bottom-0 w-px",
                    isComplete ? "bg-otto-indigo/40" : "bg-otto-hairline",
                  )}
                  aria-hidden
                />
              )}
              {/* Node. Past = filled indigo with checkmark. Current =
                  larger ring + icon, glow. Future = subtle dot. */}
              <span
                className={cn(
                  "absolute top-1 grid place-items-center rounded-full transition-colors",
                  isComplete && "left-0 h-8 w-8 bg-otto-indigo text-white",
                  isCurrent && "left-[-2px] h-9 w-9 bg-white text-otto-indigo ring-2 ring-otto-indigo shadow-[0_0_0_4px_var(--otto-indigo-soft)]",
                  isPending && "left-1 h-6 w-6 bg-otto-paper text-otto-ink-muted ring-1 ring-otto-hairline",
                )}
                aria-hidden
              >
                {isComplete && <Check className="h-4 w-4" />}
                {isCurrent && <HeroIcon statusId={step.id} />}
                {isPending && <span className="h-1.5 w-1.5 rounded-full bg-otto-ink-muted/40" />}
              </span>
              <div className="min-h-[36px]">
                <div
                  className={cn(
                    "text-[15px] leading-tight",
                    isCurrent && "font-semibold text-otto-ink",
                    isComplete && "text-otto-ink",
                    isPending && "text-otto-ink-muted",
                  )}
                >
                  {step.label}
                </div>
                <div className="mt-1 text-xs text-otto-ink-muted tabular-nums">
                  {isCurrent && <span className="text-otto-indigo font-medium">In progress · now</span>}
                  {isComplete && ts && <span>{format(new Date(ts), "MMM d · h:mm a")}</span>}
                  {isComplete && !ts && <span>Completed</span>}
                  {isPending && <span>Coming up</span>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function PerJobView({
  orderCopy,
  eta,
  lastUpdatedRelative,
  visibleStatuses,
  jobs,
  anyDelayed,
}: {
  orderCopy: string;
  eta: Date | null;
  lastUpdatedRelative: string | null;
  visibleStatuses: TrackingPayload["visibleStatuses"];
  jobs: TrackedJob[];
  anyDelayed: boolean;
}) {
  // When jobs are at different stages we show one card per job. The hero
  // headline is generic — "your sunglasses + glasses order" — and each
  // card has its own mini-status header and timeline.
  return (
    <>
      <Hero
        orderCopy={orderCopy}
        statusId={jobs[0]?.latestVisibleStatus ?? jobs[0]?.effectiveStatus ?? "in_progress"}
        headline={anyDelayed ? "Working on it" : "Multiple items in progress"}
        eta={eta}
        lastUpdatedRelative={lastUpdatedRelative}
        isDelayed={anyDelayed}
      />
      <section className="space-y-4" data-testid="track-per-job">
        {jobs.map((j, i) => (
          <div
            key={`${j.jobType}-${i}`}
            className="rounded-2xl bg-white border border-otto-hairline shadow-otto-sm px-5 sm:px-7 py-5"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-otto-ink-muted">
                  {labelForJobType(j.jobType)}
                </div>
                <div className="font-display text-lg font-semibold mt-0.5">
                  {j.latestVisibleLabel || (j.isVisibleStatus ? j.effectiveLabel : "Working on it")}
                </div>
              </div>
              <div
                className={cn(
                  "h-10 w-10 rounded-xl grid place-items-center",
                  j.isDelayed
                    ? "bg-amber-50 text-amber-700"
                    : "bg-otto-indigo-soft text-otto-indigo",
                )}
                aria-hidden
              >
                <HeroIcon statusId={j.latestVisibleStatus ?? j.effectiveStatus} />
              </div>
            </div>
            <ProgressTimelineInline
              visibleStatuses={visibleStatuses}
              currentStatusId={j.latestVisibleStatus}
              history={j.history}
            />
          </div>
        ))}
      </section>
    </>
  );
}

function ProgressTimelineInline({
  visibleStatuses,
  currentStatusId,
  history,
}: {
  visibleStatuses: TrackingPayload["visibleStatuses"];
  currentStatusId: string | null;
  history: TimelineEntry[];
}) {
  const reachedAt = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of history) m.set(h.status, h.at);
    return m;
  }, [history]);
  const currentIdx = currentStatusId
    ? visibleStatuses.findIndex((s) => s.id === currentStatusId)
    : -1;

  return (
    <ol className="relative">
      {visibleStatuses.map((step, i) => {
        const isCurrent = i === currentIdx;
        const isComplete = currentIdx >= 0 && i < currentIdx;
        const isPending = !isCurrent && !isComplete;
        const ts = reachedAt.get(step.id);
        const isLast = i === visibleStatuses.length - 1;

        return (
          <li key={step.id} className="relative pl-9 pb-3.5 last:pb-0">
            {!isLast && (
              <span
                className={cn(
                  "absolute left-[11px] top-5 bottom-0 w-px",
                  isComplete ? "bg-otto-indigo/40" : "bg-otto-hairline",
                )}
                aria-hidden
              />
            )}
            <span
              className={cn(
                "absolute top-0.5 grid place-items-center rounded-full",
                isComplete && "left-0 h-6 w-6 bg-otto-indigo text-white",
                isCurrent && "left-[-1px] h-7 w-7 bg-white text-otto-indigo ring-2 ring-otto-indigo",
                isPending && "left-1 h-4 w-4 bg-otto-paper ring-1 ring-otto-hairline",
              )}
              aria-hidden
            >
              {isComplete && <Check className="h-3 w-3" />}
              {isCurrent && <span className="h-1.5 w-1.5 rounded-full bg-otto-indigo" />}
            </span>
            <div>
              <div
                className={cn(
                  "text-sm leading-tight",
                  isCurrent && "font-semibold text-otto-ink",
                  isComplete && "text-otto-ink",
                  isPending && "text-otto-ink-muted",
                )}
              >
                {step.label}
              </div>
              <div className="mt-0.5 text-[11px] text-otto-ink-muted tabular-nums">
                {isCurrent && <span className="text-otto-indigo font-medium">Now</span>}
                {isComplete && ts && <span>{format(new Date(ts), "MMM d · h:mm a")}</span>}
                {isComplete && !ts && <span>Completed</span>}
                {isPending && <span>Coming up</span>}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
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
      className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 flex items-start gap-3"
      data-testid="track-delayed-banner"
    >
      <div className="h-9 w-9 rounded-xl bg-amber-100 grid place-items-center text-amber-700 shrink-0">
        <AlertTriangle className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-display text-base font-semibold text-amber-900 leading-tight">
          {jobCount > 1 ? "Part of your order is delayed" : "Your order is delayed"}
        </div>
        <p className="text-sm text-amber-900/80 mt-1 leading-snug">
          We're working on it{sinceRelative ? ` — flagged ${sinceRelative}` : ""}. Check back here for updates.
        </p>
      </div>
    </section>
  );
}

function NoteCard({ text }: { text: string }) {
  return (
    <section
      className="rounded-2xl bg-white border border-otto-hairline shadow-otto-sm px-5 sm:px-7 py-5"
      data-testid="track-notes"
    >
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-otto-ink-muted">
        A note for you
      </div>
      <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-wrap font-display">
        {text}
      </p>
    </section>
  );
}

function NotesTimeline({ entries }: { entries: NoteEntry[] }) {
  // Show newest first — patient comes back to the page to see what's
  // new. Each entry is its own bubble with a timestamp so the timeline
  // reads like a series of updates from the office, not a single
  // overwritten message.
  const ordered = entries.slice().sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return (
    <section
      className="rounded-2xl bg-white border border-otto-hairline shadow-otto-sm px-5 sm:px-7 py-5"
      data-testid="track-notes"
    >
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-otto-ink-muted">
        Updates from your optometrist
      </div>
      <ol className="mt-3 space-y-4">
        {ordered.map((entry) => {
          const when = new Date(entry.createdAt);
          return (
            <li
              key={entry.id}
              className="border-l-2 border-otto-accent/30 pl-4"
              data-testid={`track-note-${entry.id}`}
            >
              <div className="text-[11.5px] text-otto-ink-muted font-medium">
                {formatNoteTimestamp(when)}
              </div>
              <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap font-display text-otto-ink m-0">
                {entry.content}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function formatNoteTimestamp(d: Date): string {
  // Human-friendly: "Today, 2:14 PM" / "Yesterday, 9:03 AM" /
  // "May 8, 2:14 PM". Locale-aware time format.
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (sameDay) return `Today, ${time}`;
  if (isYesterday) return `Yesterday, ${time}`;
  const dateLabel = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${dateLabel}, ${time}`;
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
