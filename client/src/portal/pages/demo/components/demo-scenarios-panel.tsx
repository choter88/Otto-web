import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronDown, Sparkles, ArrowRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";
import { DEMO_SCENARIOS, type DemoScenario } from "../demo-scenarios";

function ScenarioCard({
  scenario,
  expanded,
  onExpand,
  onActivate,
  isActive,
}: {
  scenario: DemoScenario;
  expanded: boolean;
  onExpand: () => void;
  onActivate: () => void;
  isActive: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-white dark:bg-gray-900 transition-colors",
        isActive
          ? "border-otto-indigo ring-1 ring-otto-indigo/40"
          : "border-otto-hairline",
      )}
    >
      <button
        type="button"
        onClick={onExpand}
        className="w-full text-left px-4 pt-4 pb-3 flex items-start gap-3"
      >
        <span className="font-display font-semibold text-otto-indigo text-sm shrink-0 w-7">
          {scenario.number}
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="font-display text-base font-semibold leading-tight text-otto-ink dark:text-gray-100">
            {scenario.title}
          </h3>
          <p className="mt-1 text-xs text-otto-ink-muted leading-relaxed">
            {scenario.blurb}
          </p>
          <p className="mt-2 inline-block text-[10px] font-semibold uppercase tracking-wider text-otto-indigo bg-[var(--otto-indigo-soft)] px-2 py-0.5 rounded">
            {scenario.feature}
          </p>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-otto-ink-muted shrink-0 transition-transform mt-1",
            expanded && "rotate-180",
          )}
        />
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-1 space-y-4 border-t border-otto-hairline mt-1">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400 mb-1.5">
              Without Otto
            </p>
            <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
              {scenario.withoutOtto}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-otto-emerald mb-1.5">
              With Otto
            </p>
            <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
              {scenario.withOtto}
            </p>
          </div>
          <Button
            size="sm"
            className={cn(
              "w-full text-xs",
              isActive
                ? "bg-otto-indigo-strong hover:bg-otto-indigo-strong text-white"
                : "bg-otto-indigo hover:bg-otto-indigo-strong text-white",
            )}
            onClick={onActivate}
          >
            {isActive ? "Showing in demo" : scenario.cta.label}
            <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </div>
      )}
    </div>
  );
}

interface ScenariosListProps {
  onActivate?: () => void;
}

function ScenariosList({ onActivate }: ScenariosListProps) {
  const { activeScenarioId, dispatch } = useDemoContext();
  const [expandedId, setExpandedId] = useState<string | null>(
    DEMO_SCENARIOS[0]?.id ?? null,
  );

  const handleActivate = (s: DemoScenario) => {
    dispatch({
      type: "ACTIVATE_SCENARIO",
      scenarioId: s.id,
      activeTab: s.cta.activeTab,
      jobId: s.cta.jobId,
      detailTab: s.cta.detailTab,
      highlightedJobIds: s.cta.highlightedJobIds,
    });
    onActivate?.();
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-5 pb-3 border-b border-otto-hairline shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-otto-indigo" />
          <h2 className="font-display text-lg font-semibold text-otto-ink dark:text-gray-100">
            Try a scenario
          </h2>
        </div>
        <p className="mt-1.5 text-xs text-otto-ink-muted leading-relaxed">
          Real situations optical teams face every day — and how Otto handles them.
          Click "Show me in the demo" to jump to the relevant patient.
        </p>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
        {DEMO_SCENARIOS.map((s) => (
          <ScenarioCard
            key={s.id}
            scenario={s}
            expanded={expandedId === s.id}
            onExpand={() => setExpandedId(expandedId === s.id ? null : s.id)}
            onActivate={() => handleActivate(s)}
            isActive={activeScenarioId === s.id}
          />
        ))}
      </div>
    </div>
  );
}

/** Floating action button + popover tile (works at all breakpoints). */
export function DemoScenariosFloatingButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-otto-indigo hover:bg-otto-indigo-strong text-white px-4 h-12 shadow-otto-lg transition-colors"
        aria-label="Open scenarios"
        aria-expanded={open}
      >
        <Sparkles className="h-4 w-4" />
        <span className="text-sm font-semibold">Try a scenario</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-40 pointer-events-none">
          {/* Click-outside dismisser. Subtle on desktop, slightly darker on
              narrow screens where the tile fills more of the view. */}
          <button
            type="button"
            className="absolute inset-0 pointer-events-auto bg-black/0 sm:bg-black/0"
            onClick={() => setOpen(false)}
            aria-label="Close scenarios"
          />
          {/* Floating tile, anchored bottom-right, sized so it overlays
              the worklist without covering it entirely. On narrow screens
              it stretches to the full width minus padding. */}
          <div className="pointer-events-auto absolute bottom-[76px] right-5 left-5 sm:left-auto sm:w-[400px] max-h-[calc(100vh-120px)] flex flex-col bg-white dark:bg-gray-950 rounded-xl border border-otto-hairline shadow-otto-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute top-3 right-3 z-10 rounded-full p-1.5 hover:bg-otto-paper dark:hover:bg-gray-800"
              aria-label="Close"
            >
              <X className="h-4 w-4 text-otto-ink-muted" />
            </button>
            <ScenariosList onActivate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
