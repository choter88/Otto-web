import { useEffect, useMemo } from "react";
import { useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  AlertTriangle,
  Check,
  PackageOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Patient-facing tracking page — public, unauthenticated. By design this
// page renders only what the portal stores: a sequence of generic status
// updates with timestamps. No patient name, no office name, no provider
// info, no order details, no notes, no ETA, no identifiers of any kind.
// Otto branding only.

interface TimelineEvent {
  status: string;
  label: string;
  at: string;
}

interface TrackingPayload {
  events: TimelineEvent[];
  updatedAt: string;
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
  // Render events in chronological order (oldest first). The portal
  // already orders by occurred_at ASC; keep the same sort here defensively.
  const events = useMemo(
    () => data.events.slice().sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()),
    [data.events],
  );

  const latest = events.length > 0 ? events[events.length - 1] : null;

  return (
    <div className="space-y-4" data-testid="track-view">
      <section
        className="rounded-2xl bg-white border border-otto-hairline shadow-otto-sm overflow-hidden"
        data-testid="track-hero"
      >
        <div className="px-5 sm:px-7 pt-6 pb-6 sm:pt-8 sm:pb-7">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-otto-ink-muted">
            Order status
          </div>
          <h1
            className="font-display text-[28px] sm:text-[32px] font-semibold tracking-tight leading-tight mt-1"
            data-testid="track-headline"
          >
            {latest ? latest.label : "Your order has been received"}
          </h1>
        </div>
      </section>

      <Timeline events={events} />
    </div>
  );
}

function Timeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return (
      <section
        className="rounded-2xl bg-white border border-otto-hairline shadow-otto-sm px-5 sm:px-7 py-6"
        data-testid="track-timeline-empty"
      >
        <div className="text-sm text-otto-ink-muted">
          We'll post updates here as your order moves through each step.
        </div>
      </section>
    );
  }

  return (
    <section
      className="rounded-2xl bg-white border border-otto-hairline shadow-otto-sm px-5 sm:px-7 py-6"
      data-testid="track-timeline"
    >
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-otto-ink-muted mb-4">
        Updates
      </div>
      <ol className="relative">
        {events.map((event, i) => {
          const isLast = i === events.length - 1;
          const isLatest = i === events.length - 1;
          return (
            <li
              key={`${event.status}-${event.at}`}
              className="relative pl-10 pb-5 last:pb-0"
              data-testid={`track-event-${i}`}
            >
              {!isLast && (
                <span
                  className="absolute left-[15px] top-7 bottom-0 w-px bg-otto-indigo/40"
                  aria-hidden
                />
              )}
              <span
                className={cn(
                  "absolute top-1 grid place-items-center rounded-full",
                  isLatest
                    ? "left-[-2px] h-9 w-9 bg-white text-otto-indigo ring-2 ring-otto-indigo shadow-[0_0_0_4px_var(--otto-indigo-soft)]"
                    : "left-0 h-8 w-8 bg-otto-indigo text-white",
                )}
                aria-hidden
              >
                <Check className="h-4 w-4" />
              </span>
              <div className="min-h-[36px]">
                <div
                  className={cn(
                    "text-[15px] leading-tight",
                    isLatest ? "font-semibold text-otto-ink" : "text-otto-ink",
                  )}
                >
                  {event.label}
                </div>
                <div className="mt-1 text-xs text-otto-ink-muted tabular-nums">
                  {formatEventTimestamp(new Date(event.at))}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function formatEventTimestamp(d: Date): string {
  return format(d, "MMM d · h:mm a");
}
