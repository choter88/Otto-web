// Mirrors: otto-job-tracker/client/src/components/sidebar.tsx
import { useState, useEffect } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Briefcase,
  Archive,
  AlertTriangle,
  Star,
  Bell,
  Settings,
  Tablet,
  PanelLeft,
  PanelLeftClose,
  MoreVertical,
  BarChart3,
  FolderInput,
  LayoutGrid,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";
import logoSymbol from "@/portal/assets/logo-symbol.png";

type NavItem = {
  id: string;
  label: string;
  icon: typeof Briefcase;
  badge?: number | null;
  badgeStyle?: "default" | "alert" | "warn";
};

export default function DemoSidebar() {
  const { jobs, overdueJobs, flaggedJobIds, activeTab, currentUser, officeSettings, dispatch } =
    useDemoContext();

  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("otto.demo.sidebar.collapsed");
      if (stored === "1") setCollapsed(true);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("otto.demo.sidebar.collapsed", collapsed ? "1" : "0");
    } catch { /* ignore */ }
  }, [collapsed]);

  const jobsItems: NavItem[] = [
    { id: "all", label: "Worklist", icon: Briefcase, badge: jobs.length || null },
    { id: "important", label: "Starred", icon: Star, badge: flaggedJobIds.size || null, badgeStyle: "warn" },
    { id: "overdue", label: "Overdue", icon: AlertTriangle, badge: overdueJobs.length || null, badgeStyle: "alert" },
    { id: "past", label: "Past Jobs", icon: Archive },
  ];

  const officeItems: NavItem[] = [
    { id: "order-sheets", label: "Order Sheets", icon: FolderInput },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "notification-rules", label: "Overdue Rules", icon: Bell },
    { id: "settings", label: "Settings", icon: Settings },
    { id: "more", label: "More features", icon: LayoutGrid },
  ];

  const betaItems: NavItem[] = [
    { id: "tablet", label: "Tablet View", icon: Tablet },
  ];

  const handleTabChange = (tab: string) => dispatch({ type: "SET_ACTIVE_TAB", tab });

  const initials = `${currentUser.firstName[0]}${currentUser.lastName[0]}`.toUpperCase();
  const fullName = `${currentUser.firstName} ${currentUser.lastName}`;

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;

    const badgeClass =
      item.badgeStyle === "alert"
        ? "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400"
        : item.badgeStyle === "warn"
          ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
          : "text-otto-ink-muted bg-otto-paper";

    return (
      <Tooltip key={item.id} delayDuration={collapsed ? 100 : 999999}>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => handleTabChange(item.id)}
            className={cn(
              "w-full h-8 px-3 rounded-lg flex items-center gap-[11px] text-[13px] font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive
                ? "bg-white dark:bg-gray-900 text-otto-ink dark:text-gray-100 shadow-[0_0_0_1px_var(--otto-hairline),0_1px_1px_rgba(28,38,60,0.03)]"
                : "text-otto-ink-muted hover:bg-otto-hairline/50 hover:text-otto-ink dark:hover:text-gray-100",
              collapsed && "justify-center px-0",
            )}
          >
            <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-otto-indigo" : "")} />
            {!collapsed && (
              <>
                <span className="flex-1 min-w-0 truncate text-left">{item.label}</span>
                {item.badge != null && item.badge > 0 && (
                  <span
                    className={cn(
                      "font-mono text-[10.5px] font-medium px-1.5 rounded-full leading-[18px] tabular-nums",
                      badgeClass,
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            )}
          </button>
        </TooltipTrigger>
        {collapsed && (
          <TooltipContent side="right" align="center">
            {item.label}
            {item.badge != null && item.badge > 0 ? ` · ${item.badge}` : ""}
          </TooltipContent>
        )}
      </Tooltip>
    );
  };

  return (
    <aside
      className={cn(
        "flex flex-col gap-1 px-2.5 py-3.5 transition-[width] duration-200 overflow-hidden bg-otto-paper dark:bg-gray-900/50 border-r border-otto-hairline shrink-0",
        collapsed ? "w-14" : "w-56",
      )}
    >
      {/* Brand block */}
      <div className="flex items-center gap-1.5 pb-2 px-1 min-h-10">
        <button
          type="button"
          onClick={() => collapsed && setCollapsed(false)}
          className={cn(
            "flex items-center gap-2.5 flex-1 min-w-0 -mx-1 px-1 py-1 rounded-md",
            collapsed ? "cursor-pointer hover:bg-otto-hairline/50" : "cursor-default",
          )}
          aria-label={collapsed ? "Expand sidebar" : undefined}
        >
          <div className="w-8 h-8 rounded-md bg-white dark:bg-gray-900 grid place-items-center shrink-0 overflow-hidden border border-otto-hairline">
            <img src={logoSymbol} alt="Otto" className="w-6 h-6 object-contain" />
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <div className="font-display font-semibold text-[14.5px] leading-tight text-otto-ink dark:text-gray-100 truncate">
                {officeSettings.name}
              </div>
              <div className="font-mono text-[10.5px] text-otto-ink-muted lowercase mt-0.5">
                otto host
              </div>
            </div>
          )}
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="w-7 h-7 rounded-md grid place-items-center text-otto-ink-muted hover:bg-otto-hairline/60 hover:text-otto-ink shrink-0"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto -mx-0.5 px-0.5 flex flex-col gap-0.5">
        {/* Jobs section */}
        {!collapsed && (
          <div className="text-[10px] uppercase tracking-[0.12em] text-otto-ink-muted font-semibold px-3 pt-4 pb-1.5">
            Jobs
          </div>
        )}
        {collapsed && <div className="h-2" />}
        {jobsItems.map(renderItem)}

        {/* Office section */}
        {!collapsed && (
          <div className="text-[10px] uppercase tracking-[0.12em] text-otto-ink-muted font-semibold px-3 pt-4 pb-1.5">
            Office
          </div>
        )}
        {collapsed && <div className="h-3" />}
        {officeItems.map(renderItem)}

        {/* Beta section */}
        {!collapsed && (
          <div className="text-[10px] uppercase tracking-[0.12em] text-otto-ink-muted font-semibold px-3 pt-4 pb-1.5">
            Beta
          </div>
        )}
        {collapsed && <div className="h-3" />}
        {betaItems.map(renderItem)}
      </nav>

      {/* Expand button (when collapsed) */}
      {collapsed && (
        <Tooltip delayDuration={100}>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="w-full h-8 rounded-md grid place-items-center text-otto-ink-muted hover:bg-otto-hairline/60 hover:text-otto-ink mb-1"
              aria-label="Expand sidebar"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Expand sidebar</TooltipContent>
        </Tooltip>
      )}

      {/* User pod */}
      <div className="border-t border-otto-hairline pt-2 mt-1">
        <button
          type="button"
          className={cn(
            "w-full p-1.5 rounded-md flex items-center gap-2.5 text-left hover:bg-otto-hairline/50",
            collapsed && "justify-center",
          )}
        >
          <div
            className="w-7 h-7 rounded-full grid place-items-center text-white text-[11px] font-semibold shrink-0 tracking-wide"
            style={{ background: "linear-gradient(140deg, #284c87, #1c3661)" }}
          >
            {initials}
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 min-w-0">
                <div className="text-[12.5px] font-medium leading-tight text-otto-ink dark:text-gray-100 truncate">
                  {fullName}
                </div>
                <div className="font-mono text-[10.5px] text-otto-ink-muted mt-0.5 truncate capitalize">
                  {currentUser.role.replace(/_/g, " ")}
                </div>
              </div>
              <MoreVertical className="h-3.5 w-3.5 text-otto-ink-muted shrink-0" />
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
