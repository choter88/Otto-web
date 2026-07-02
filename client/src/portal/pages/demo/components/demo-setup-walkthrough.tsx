// Guided setup walkthrough for the /demo entry flow. Walks a
// prospect through three customizability touchpoints — statuses,
// job types, destinations — and then drops them into the live demo
// worklist with their additions applied. The walkthrough mutates
// the same DemoProvider state the worklist reads, so anything they
// add here visibly shows up on the next screen ("you set this up,
// now it's yours" moment).
//
// Mirrors the desktop's setup-wizard structure (otto-job-tracker's
// `client/src/pages/setup-wizard/`) but stripped to the three
// customizability steps a prospect needs to see to understand the
// product. No identifier-mode, no notification rules, no EHR
// import — those are operationally important once you're an Otto
// customer but they don't sell the "Otto adapts to me" pitch.

import { useState } from "react";
import { useDemoContext } from "../demo-context";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Sparkles,
  Layers,
  Briefcase,
  Building2,
  X,
} from "lucide-react";
import { ColorPill, AddItemModal } from "./demo-settings-viewer";
import type { DemoCustomItem } from "../demo-types";
import BookDemoButton from "./demo-book-demo-button";

interface Props {
  onComplete: () => void;
  onCancel: () => void;
}

type StepId = "welcome" | "statuses" | "job_types" | "destinations" | "done";

interface Step {
  id: StepId;
  title: string;
  subtitle: string;
  icon: typeof Sparkles;
}

const STEPS: Step[] = [
  {
    id: "welcome",
    title: "Make Otto yours",
    subtitle: "Three quick customizations. Whatever you set here will show up in the demo on the next screen.",
    icon: Sparkles,
  },
  {
    id: "statuses",
    title: "Statuses",
    subtitle: "The stages each order moves through — from creation to ready-for-pickup. Add a stage your office uses that isn't here.",
    icon: Layers,
  },
  {
    id: "job_types",
    title: "Job types",
    subtitle: "What you're making. Add specialty work — sports glasses, prosthetic lenses, anything you bill differently.",
    icon: Briefcase,
  },
  {
    id: "destinations",
    title: "Labs & destinations",
    subtitle: "Track which lab or supplier each order goes to so you know where to chase ETAs.",
    icon: Building2,
  },
  {
    id: "done",
    title: "You're set",
    subtitle: "Open the demo to see your customizations applied across the worklist, job details, and reporting.",
    icon: Check,
  },
];

export default function DemoSetupWalkthrough({ onComplete, onCancel }: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const step = STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === STEPS.length - 1;
  const Icon = step.icon;

  return (
    <div className="min-h-screen bg-otto-paper text-otto-ink antialiased flex flex-col">
      <header className="px-6 py-3.5 flex items-center justify-between border-b border-otto-hairline bg-white">
        <div className="flex items-center gap-2">
          <span className="font-display text-lg font-semibold text-otto-ink">Otto</span>
          <span className="text-xs uppercase tracking-[0.15em] text-otto-ink-muted ml-2">
            Setup walkthrough
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="text-otto-ink-muted hover:text-otto-ink"
          onClick={onCancel}
          data-testid="demo-setup-cancel"
        >
          <X className="h-4 w-4 mr-1.5" />
          Skip setup
        </Button>
      </header>

      {/* Progress strip */}
      <div className="border-b border-otto-hairline bg-white">
        <div className="max-w-3xl mx-auto px-6 py-3 flex items-center gap-2">
          {STEPS.map((s, i) => (
            <div
              key={s.id}
              className="flex-1 h-1 rounded-full bg-otto-paper overflow-hidden"
              data-testid={`demo-setup-progress-${s.id}`}
            >
              <div
                className={
                  i <= stepIdx
                    ? "h-full bg-otto-indigo transition-all"
                    : "h-full bg-transparent"
                }
                style={{ width: i <= stepIdx ? "100%" : "0%" }}
              />
            </div>
          ))}
        </div>
      </div>

      <main className="flex-1 px-6 py-10">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-10 w-10 rounded-xl bg-otto-indigo-soft text-otto-indigo grid place-items-center">
              <Icon className="h-5 w-5" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-otto-ink-muted m-0">
              Step {stepIdx + 1} of {STEPS.length}
            </p>
          </div>
          <h1
            className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-otto-ink m-0"
            data-testid={`demo-setup-step-${step.id}`}
          >
            {step.title}
          </h1>
          <p className="mt-2 text-otto-ink-muted leading-relaxed m-0">{step.subtitle}</p>

          <div className="mt-6 rounded-2xl bg-white border border-otto-hairline shadow-otto-sm p-6">
            {step.id === "welcome" && <WelcomeBody />}
            {step.id === "statuses" && <StatusesStep />}
            {step.id === "job_types" && <JobTypesStep />}
            {step.id === "destinations" && <DestinationsStep />}
            {step.id === "done" && <DoneBody />}
          </div>
        </div>
      </main>

      <footer className="px-6 py-4 border-t border-otto-hairline bg-white">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            onClick={() => setStepIdx(Math.max(0, stepIdx - 1))}
            disabled={isFirst}
            data-testid="demo-setup-back"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
          <Button
            onClick={() => {
              if (isLast) onComplete();
              else setStepIdx(stepIdx + 1);
            }}
            className="bg-otto-indigo hover:bg-otto-indigo-strong text-white"
            data-testid="demo-setup-next"
          >
            {isLast ? "Open the demo" : "Next"}
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        </div>
      </footer>
    </div>
  );
}

// ── Step bodies ────────────────────────────────────────────

function WelcomeBody() {
  return (
    <div className="space-y-3 text-otto-ink leading-relaxed">
      <p className="m-0">
        Most optical-order tools either lock you into a fixed workflow or
        leave you stuck in Excel. Otto goes the other way: every status, job
        type, lab, and column on the worklist is yours to define.
      </p>
      <p className="m-0">
        We'll touch the three biggest customizations so you can see the
        shape. Anything you add will be visible the moment you open the demo
        worklist.
      </p>
    </div>
  );
}

function StatusesStep() {
  const { officeSettings, dispatch } = useDemoContext();
  const [addOpen, setAddOpen] = useState(false);

  return (
    <CustomizationStep
      items={officeSettings.customStatuses}
      onAdd={() => setAddOpen(true)}
      addLabel="Add status"
      emptyHint="No statuses yet — add your first one."
    >
      <AddItemModal
        open={addOpen}
        onOpenChange={setAddOpen}
        typeLabel="Status"
        existingColors={officeSettings.customStatuses.map((s) => s.color)}
        onAdd={(item) => dispatch({ type: "ADD_CUSTOM_STATUS", item })}
      />
    </CustomizationStep>
  );
}

function JobTypesStep() {
  const { officeSettings, dispatch } = useDemoContext();
  const [addOpen, setAddOpen] = useState(false);

  return (
    <CustomizationStep
      items={officeSettings.customJobTypes}
      onAdd={() => setAddOpen(true)}
      addLabel="Add job type"
      emptyHint="No job types yet — add your first one."
    >
      <AddItemModal
        open={addOpen}
        onOpenChange={setAddOpen}
        typeLabel="Job Type"
        existingColors={officeSettings.customJobTypes.map((t) => t.color)}
        onAdd={(item) => dispatch({ type: "ADD_CUSTOM_JOB_TYPE", item })}
      />
    </CustomizationStep>
  );
}

function DestinationsStep() {
  const { officeSettings, dispatch } = useDemoContext();
  const [addOpen, setAddOpen] = useState(false);

  return (
    <CustomizationStep
      items={officeSettings.customOrderDestinations}
      onAdd={() => setAddOpen(true)}
      addLabel="Add destination"
      emptyHint="No destinations yet — add your first lab."
    >
      <AddItemModal
        open={addOpen}
        onOpenChange={setAddOpen}
        typeLabel="Destination"
        existingColors={officeSettings.customOrderDestinations.map((d) => d.color)}
        onAdd={(item) => dispatch({ type: "ADD_CUSTOM_DESTINATION", item })}
      />
    </CustomizationStep>
  );
}

function DoneBody() {
  const { officeSettings } = useDemoContext();
  const counts = [
    { label: "statuses", count: officeSettings.customStatuses.length },
    { label: "job types", count: officeSettings.customJobTypes.length },
    { label: "labs", count: officeSettings.customOrderDestinations.length },
  ];
  return (
    <div className="space-y-4">
      <p className="m-0 text-otto-ink leading-relaxed">
        Your demo office now has:
      </p>
      <ul className="grid grid-cols-3 gap-3 m-0 list-none p-0">
        {counts.map((c) => (
          <li
            key={c.label}
            className="rounded-xl bg-otto-paper border border-otto-hairline p-4 text-center"
          >
            <div className="font-display text-2xl font-semibold text-otto-ink">{c.count}</div>
            <div className="text-xs uppercase tracking-wider text-otto-ink-muted mt-1">
              {c.label}
            </div>
          </li>
        ))}
      </ul>
      <p className="m-0 text-sm text-otto-ink-muted leading-relaxed">
        Open the demo to see the full picture — worklist, job details, comments, tracking links, reporting. You can keep customizing from <em>Settings</em> in the demo whenever you want.
      </p>
      <div className="mt-6">
        <BookDemoButton label="Book a live demo with us" />
      </div>
    </div>
  );
}

// ── Shared step body for the three list-based steps ────────

function CustomizationStep({
  items,
  onAdd,
  addLabel,
  emptyHint,
  children,
}: {
  items: DemoCustomItem[];
  onAdd: () => void;
  addLabel: string;
  emptyHint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-otto-ink-muted m-0">
          {items.length === 0 ? emptyHint : `${items.length} configured`}
        </p>
        <Button size="sm" onClick={onAdd} className="bg-otto-indigo hover:bg-otto-indigo-strong text-white">
          <Plus className="h-3.5 w-3.5 mr-1.5" />
          {addLabel}
        </Button>
      </div>
      <div className="space-y-2">
        {items.length === 0 ? (
          <div className="text-sm text-otto-ink-muted text-center py-6 border border-dashed border-otto-hairline rounded-lg">
            Click "{addLabel}" to add your first one.
          </div>
        ) : (
          items.map((item) => <ColorPill key={item.id} item={item} />)
        )}
      </div>
      {children}
    </div>
  );
}
