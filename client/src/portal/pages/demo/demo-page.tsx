// Mirrors layout: otto-job-tracker/client/src/pages/dashboard.tsx
import { TooltipProvider } from "@/components/ui/tooltip";
import { DemoProvider, useDemoContext } from "./demo-context";
import DemoBanner from "./components/demo-banner";
import DemoSidebar from "./components/demo-sidebar";
import DemoWorklist from "./components/demo-worklist";
import DemoImportant from "./components/demo-important";
import DemoPastJobs from "./components/demo-past-jobs";
import DemoOverdue from "./components/demo-overdue";
import DemoNotificationRules from "./components/demo-notification-rules";
import DemoSettingsViewer from "./components/demo-settings-viewer";
import DemoTabletView from "./components/demo-tablet-view";
import DemoJobDetailSheet from "./components/demo-job-detail-sheet";
import {
  DemoScenariosPanel,
  DemoScenariosFloatingButton,
} from "./components/demo-scenarios-panel";

function DemoContent() {
  const { activeTab } = useDemoContext();

  const titles: Record<string, string> = {
    all: "Worklist",
    important: "Important",
    past: "Past Jobs",
    overdue: "Overdue",
    tablet: "Tablet View",
    "notification-rules": "Overdue Rules",
    settings: "Settings",
  };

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
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 flex min-w-0 overflow-hidden">
          <DemoSidebar />
          <main className="flex-1 overflow-y-auto">
            <div className="p-6">
              {activeTab !== "notification-rules" && activeTab !== "settings" && activeTab !== "tablet" && (
                <h1 className="font-display text-2xl font-semibold tracking-tight mb-4 text-otto-ink dark:text-gray-100">
                  {titles[activeTab] || "Worklist"}
                </h1>
              )}
              {activeTab === "all" && <DemoWorklist />}
              {activeTab === "important" && <DemoImportant />}
              {activeTab === "past" && <DemoPastJobs />}
              {activeTab === "overdue" && <DemoOverdue />}
              {activeTab === "tablet" && <DemoTabletView />}
              {activeTab === "notification-rules" && <DemoNotificationRules />}
              {activeTab === "settings" && <DemoSettingsViewer />}
            </div>
          </main>
        </div>
        <DemoScenariosPanel />
      </div>
      <DemoJobDetailSheet />
      <DemoScenariosFloatingButton />
    </div>
  );
}

export default function DemoPage() {
  return (
    <TooltipProvider>
      <DemoProvider>
        <DemoContent />
      </DemoProvider>
    </TooltipProvider>
  );
}
