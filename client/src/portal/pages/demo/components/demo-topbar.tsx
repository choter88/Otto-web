// Mirrors: otto-job-tracker/client/src/components/topbar.tsx
import { Bell, HelpCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDemoContext } from "../demo-context";

const TAB_LABELS: Record<string, string> = {
  all: "Worklist",
  important: "Starred",
  overdue: "Overdue",
  past: "Past Jobs",
  tablet: "Tablet View",
  "order-sheets": "Order Sheets",
  analytics: "Analytics",
  more: "More features",
  "notification-rules": "Overdue Rules",
  settings: "Settings",
};

function HealthPill() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className="inline-flex items-center gap-2 px-3 py-[5px] rounded-full text-[11.5px] font-medium whitespace-nowrap text-otto-emerald"
          style={{ background: "rgba(47, 158, 110, 0.10)" }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-otto-emerald" />
          Host healthy
        </span>
      </TooltipTrigger>
      <TooltipContent>Connected to the host. Data is in sync.</TooltipContent>
    </Tooltip>
  );
}

export default function DemoTopbar() {
  const { activeTab } = useDemoContext();
  const label = TAB_LABELS[activeTab] || "Otto";

  return (
    <header className="bg-white dark:bg-gray-900 border-b border-otto-hairline px-5 h-[52px] flex items-center gap-3 shrink-0">
      <span className="font-display text-[15px] font-semibold text-otto-ink dark:text-gray-100 truncate">
        {label}
      </span>

      <span className="flex-1" />

      <HealthPill />

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="relative w-8 h-8 rounded-md grid place-items-center text-otto-ink-muted hover:bg-otto-hairline/60 hover:text-otto-ink"
            aria-label="Notifications"
          >
            <Bell className="h-[15px] w-[15px]" />
          </button>
        </TooltipTrigger>
        <TooltipContent>No new notifications</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="w-8 h-8 rounded-md grid place-items-center text-otto-ink-muted hover:bg-otto-hairline/60 hover:text-otto-ink"
            aria-label="Help and feedback"
          >
            <HelpCircle className="h-[15px] w-[15px]" />
          </button>
        </TooltipTrigger>
        <TooltipContent>Help &amp; feedback</TooltipContent>
      </Tooltip>
    </header>
  );
}
