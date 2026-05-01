// Mirrors layout: otto-job-tracker/client/src/pages/dashboard.tsx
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
import {
  DemoScenariosPanel,
  DemoScenariosFloatingButton,
} from "./components/demo-scenarios-panel";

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
      <div className="flex flex-1 overflow-hidden">
        <div className="flex flex-1 min-w-0 overflow-hidden">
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
              </div>
            </main>
          </div>
        </div>
        <DemoScenariosPanel />
      </div>
      <DemoJobDetailModal />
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
