// Entry screen for /demo. Prospects pick between a guided setup
// walkthrough (which showcases Otto's customizability — statuses,
// job types, destinations — and then drops them into the demo with
// their choices applied) OR jumping straight to the worklist with
// default sample data.
//
// Customizability is the #1 differentiator vs Excel sheets and
// rigid optometry SaaS, but it's invisible from outside — sample
// data is sample data. The walkthrough makes it tangible in ~1 min.

import { Button } from "@/components/ui/button";
import { ArrowRight, Sparkles, FastForward } from "lucide-react";
import BookDemoButton from "./demo-book-demo-button";

interface Props {
  onWalkthrough: () => void;
  onSkip: () => void;
}

export default function DemoChooser({ onWalkthrough, onSkip }: Props) {
  return (
    <div className="min-h-screen bg-otto-paper text-otto-ink antialiased flex flex-col">
      <header className="px-6 py-4 flex items-center justify-center border-b border-otto-hairline bg-white">
        <div className="flex items-center gap-2">
          <span className="font-display text-lg font-semibold text-otto-ink">Otto</span>
          <span className="text-xs uppercase tracking-[0.15em] text-otto-ink-muted ml-2">
            Interactive demo
          </span>
        </div>
      </header>

      <main className="flex-1 grid place-items-center px-6 py-12">
        <div className="w-full max-w-3xl">
          <div className="text-center mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-otto-indigo mb-3">
              Try it with sample data
            </p>
            <h1
              className="font-display text-3xl md:text-4xl font-semibold tracking-tight leading-tight text-otto-ink"
              data-testid="demo-chooser-headline"
            >
              How would you like to start?
            </h1>
            <p className="mt-3 text-otto-ink-muted max-w-xl mx-auto leading-relaxed">
              Otto adapts to how your office actually runs — statuses, labs, custom columns. See for yourself, then explore the worklist.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={onWalkthrough}
              className="group text-left rounded-2xl bg-white border border-otto-hairline hover:border-otto-indigo hover:shadow-otto-lg transition-all p-6 flex flex-col"
              data-testid="demo-chooser-walkthrough"
            >
              <div className="h-11 w-11 rounded-xl bg-otto-indigo-soft text-otto-indigo grid place-items-center mb-4 group-hover:bg-otto-indigo group-hover:text-white transition-colors">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="flex items-baseline gap-2 mb-1">
                <h2 className="font-display text-lg font-semibold text-otto-ink m-0">
                  Walk through setup
                </h2>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-otto-ink-muted">
                  ~1 min
                </span>
              </div>
              <p className="text-sm text-otto-ink-muted leading-relaxed flex-1 m-0">
                Customize the statuses, job types, and labs to your office. The demo opens with everything you chose already in place.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-otto-indigo">
                Start setup
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={onSkip}
              className="group text-left rounded-2xl bg-white border border-otto-hairline hover:border-otto-ink hover:shadow-otto-sm transition-all p-6 flex flex-col"
              data-testid="demo-chooser-skip"
            >
              <div className="h-11 w-11 rounded-xl bg-otto-paper text-otto-ink-muted ring-1 ring-otto-hairline grid place-items-center mb-4 group-hover:text-otto-ink transition-colors">
                <FastForward className="h-5 w-5" />
              </div>
              <div className="flex items-baseline gap-2 mb-1">
                <h2 className="font-display text-lg font-semibold text-otto-ink m-0">
                  Skip to the demo
                </h2>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-otto-ink-muted">
                  Instant
                </span>
              </div>
              <p className="text-sm text-otto-ink-muted leading-relaxed flex-1 m-0">
                Jump straight into a sample worklist with the standard optical setup pre-configured.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-otto-ink">
                Open demo
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>
          </div>

          <p className="mt-8 text-center text-xs text-otto-ink-muted">
            Sample data only. Nothing you do here affects a real office or syncs anywhere.
          </p>
        </div>
      </main>

      <footer className="px-6 py-4 flex items-center justify-center gap-2 border-t border-otto-hairline bg-white">
        <Button
          variant="ghost"
          size="sm"
          className="text-otto-ink-muted hover:text-otto-ink"
          onClick={() => (window.location.href = "/")}
          data-testid="demo-chooser-back-home"
        >
          ← Back to home
        </Button>
        <span className="text-otto-hairline" aria-hidden="true">·</span>
        <BookDemoButton variant="ghost" size="sm" label="Book a live demo" />
      </footer>
    </div>
  );
}
