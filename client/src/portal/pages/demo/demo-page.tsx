// Mirrors layout: otto-job-tracker/client/src/pages/dashboard.tsx
import { useEffect, useState } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DemoProvider, useDemoContext } from "./demo-context";
import DemoBanner from "./components/demo-banner";
import DemoTopbar from "./components/demo-topbar";
import DemoSidebar from "./components/demo-sidebar";
import DemoWorklist from "./components/demo-worklist";
import DemoImportant from "./components/demo-important";
import DemoPastJobs from "./components/demo-past-jobs";
import DemoOverdue from "./components/demo-overdue";
import DemoNotificationRules from "./components/demo-notification-rules";
import DemoSettingsViewer from "./components/demo-settings-viewer";
import DemoTabletView from "./components/demo-tablet-view";
import DemoJobDetailModal from "./components/demo-job-detail-modal";
import { DemoScenariosTopBar } from "./components/demo-scenarios-panel";
import DemoChooser from "./components/demo-chooser";
import DemoSetupWalkthrough from "./components/demo-setup-walkthrough";
import DemoFeatureTeaser from "./components/demo-feature-teaser";

function DemoContent() {
  const { activeTab } = useDemoContext();

  // Scope --primary to Otto indigo so all desktop-mirrored components
  // (badges, accents, focus rings) match the desktop app's brand color
  // without affecting the rest of the portal.
  const ottoScope = { ["--primary" as any]: "234 100% 68%" } as React.CSSProperties;

  return (
    <div
      className="h-screen flex flex-col bg-background text-foreground"
      style={ottoScope}
    >
      <DemoBanner />
      <DemoScenariosTopBar />
      <div className="flex flex-1 overflow-hidden">
        <DemoSidebar />
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <DemoTopbar />
          <main className="flex-1 overflow-y-auto">
            <div className="p-6">
              {activeTab === "all" && <DemoWorklist />}
              {activeTab === "important" && <DemoImportant />}
              {activeTab === "past" && <DemoPastJobs />}
              {activeTab === "overdue" && <DemoOverdue />}
              {activeTab === "tablet" && <DemoTabletView />}
              {activeTab === "notification-rules" && <DemoNotificationRules />}
              {activeTab === "settings" && <DemoSettingsViewer />}
              {activeTab === "order-sheets" && (
                <DemoFeatureTeaser
                  title="Order-sheet automation"
                  pitch="Point Otto at the folder your scanner or EHR drops order sheets into. It reads each one, creates the job automatically, and routes anything it's unsure about to a Needs-attention queue — correct it once and Otto remembers next time."
                  clipKey="order_sheets"
                  bullets={[
                    "Watch a folder — no manual re-typing",
                    "Low-confidence scans land in Needs attention",
                    "Learns your corrections over time",
                  ]}
                />
              )}
              {activeTab === "analytics" && (
                <DemoFeatureTeaser
                  title="Analytics & reporting"
                  pitch="See backlog health, throughput, and how long jobs really take — filtered by date range, job type, and lab."
                  clipKey="analytics"
                  bullets={[
                    "Median & 90th-percentile completion time",
                    "Redo and cancellation rates",
                    "Overdue and starred watchlists",
                  ]}
                />
              )}
              {activeTab === "more" && (
                <DemoFeatureTeaser
                  title="More in the full app"
                  pitch="The desktop app also includes:"
                  bullets={[
                    "Team & seat management",
                    "EHR / CSV import with saved column mappings",
                    "Attachments — insurance cards, Rx scans, lab receipts",
                    "Per-status patient SMS templates",
                    "Tray-number mode for name-free privacy",
                  ]}
                />
              )}
            </div>
          </main>
        </div>
      </div>
      <DemoJobDetailModal />
    </div>
  );
}

// Phase machine for the /demo route. First-time arrivals see the
// chooser, then optionally the guided setup walkthrough, then the
// main demo. Once the visitor reaches "main" we remember that for
// the session so a page refresh keeps them in the worklist rather
// than bouncing them back to the chooser. The DemoProvider wraps
// every phase so customizations made during the walkthrough carry
// into the main demo unchanged.
type DemoPhase = "chooser" | "setup" | "main";
const PHASE_STORAGE_KEY = "otto-demo-phase";

function DemoFlow() {
  const [phase, setPhase] = useState<DemoPhase>(() => {
    if (typeof window === "undefined") return "chooser";
    try {
      const saved = window.sessionStorage.getItem(PHASE_STORAGE_KEY);
      return saved === "main" ? "main" : "chooser";
    } catch {
      return "chooser";
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (phase === "main") {
        window.sessionStorage.setItem(PHASE_STORAGE_KEY, "main");
      } else {
        window.sessionStorage.removeItem(PHASE_STORAGE_KEY);
      }
    } catch {
      // sessionStorage may be unavailable (private mode); silent fallback
      // — the in-memory state still drives the flow correctly.
    }
  }, [phase]);

  if (phase === "chooser") {
    return (
      <DemoChooser
        onWalkthrough={() => setPhase("setup")}
        onSkip={() => setPhase("main")}
      />
    );
  }
  if (phase === "setup") {
    return (
      <DemoSetupWalkthrough
        onComplete={() => setPhase("main")}
        onCancel={() => setPhase("main")}
      />
    );
  }
  return <DemoContent />;
}

export default function DemoPage() {
  return (
    <TooltipProvider>
      <DemoProvider>
        <DemoFlow />
      </DemoProvider>
    </TooltipProvider>
  );
}
