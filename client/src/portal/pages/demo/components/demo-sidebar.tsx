// Mirrors: otto-job-tracker/client/src/components/sidebar.tsx
import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Briefcase,
  Archive,
  AlertTriangle,
  Star,
  Bell,
  SlidersHorizontal,
  Tablet,
  PanelLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";
import logoSymbol from "@/portal/assets/logo-symbol.png";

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

  const menuItems = [
    { id: "all", label: "Worklist", icon: Briefcase, badge: jobs.length > 0 ? jobs.length : null },
    { id: "important", label: "Important", icon: Star, badge: flaggedJobIds.size > 0 ? flaggedJobIds.size : null },
    { id: "past", label: "Past Jobs", icon: Archive, badge: null },
    {
      id: "overdue",
      label: "Overdue",
      icon: AlertTriangle,
      badge: overdueJobs.length > 0 ? overdueJobs.length : null,
      variant: overdueJobs.length > 0 ? "destructive" as const : "default" as const,
    },
  ];

  const bottomMenuItems = [
    { id: "tablet", label: "Tablet View", icon: Tablet },
    { id: "notification-rules", label: "Overdue Rules", icon: Bell },
    { id: "settings", label: "Settings", icon: SlidersHorizontal },
  ];

  const handleTabChange = (tab: string) => dispatch({ type: "SET_ACTIVE_TAB", tab });

  const ICON_COL = "w-20";
  const EXPANDED_W = "w-64";

  return (
    <aside
      className={cn(
        "bg-card border-r border-border flex flex-col pb-3 transition-[width] duration-200 overflow-hidden shrink-0",
        collapsed ? ICON_COL : EXPANDED_W,
      )}
    >
      {/* Header */}
      <div className="flex items-center h-14 border-b border-border">
        <div className={cn("flex items-center justify-center shrink-0", collapsed ? "w-20" : "w-16")}>
          <span className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background p-1">
            <img src={logoSymbol} alt="Otto" className="h-full w-full object-contain" />
          </span>
        </div>
        {!collapsed && (
          <div className="flex-1 flex items-center justify-between pr-3 min-w-0">
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{officeSettings.name}</p>
              <p className="text-[11px] text-muted-foreground capitalize">{currentUser.role}</p>
            </div>
            <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => setCollapsed(true)}>
              <PanelLeft className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Main menu */}
      <nav className="flex-1 overflow-y-auto py-2 space-y-0.5 px-2">
        {menuItems.map((item) => (
          <Tooltip key={item.id} delayDuration={collapsed ? 100 : 999999}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => handleTabChange(item.id)}
                className={cn(
                  "w-full text-sm font-medium rounded-md h-10 flex items-center transition-colors",
                  "hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  activeTab === item.id
                    ? "border-l-[3px] border-l-primary bg-accent text-accent-foreground"
                    : "border-l-[3px] border-l-transparent text-muted-foreground",
                )}
              >
                <div className={cn("flex items-center justify-center shrink-0", collapsed ? "w-full" : "w-12")}>
                  <item.icon className="h-4 w-4" />
                </div>
                {!collapsed && (
                  <div className="flex-1 flex items-center justify-between pr-2 min-w-0">
                    <span className="truncate">{item.label}</span>
                    {item.badge != null && (
                      <Badge
                        variant={item.variant || "secondary"}
                        className="ml-2 text-[10px] px-1.5 py-0 h-5"
                      >
                        {item.badge}
                      </Badge>
                    )}
                  </div>
                )}
                {collapsed && item.badge != null && (
                  <Badge
                    variant={item.variant || "secondary"}
                    className="absolute top-0 right-0.5 text-[10px] px-1 py-0 h-4 min-w-4"
                  >
                    {item.badge}
                  </Badge>
                )}
              </button>
            </TooltipTrigger>
            {collapsed && (
              <TooltipContent side="right" sideOffset={8}>
                {item.label}
                {item.badge != null && ` (${item.badge})`}
              </TooltipContent>
            )}
          </Tooltip>
        ))}

        <div className="border-t border-border my-2" />

        {bottomMenuItems.map((item) => (
          <Tooltip key={item.id} delayDuration={collapsed ? 100 : 999999}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => handleTabChange(item.id)}
                className={cn(
                  "w-full text-sm font-medium rounded-md h-10 flex items-center transition-colors",
                  "hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  activeTab === item.id
                    ? "border-l-[3px] border-l-primary bg-accent text-accent-foreground"
                    : "border-l-[3px] border-l-transparent text-muted-foreground",
                )}
              >
                <div className={cn("flex items-center justify-center shrink-0", collapsed ? "w-full" : "w-12")}>
                  <item.icon className="h-4 w-4" />
                </div>
                {!collapsed && (
                  <span className="truncate pr-2">{item.label}</span>
                )}
              </button>
            </TooltipTrigger>
            {collapsed && (
              <TooltipContent side="right" sideOffset={8}>
                {item.label}
              </TooltipContent>
            )}
          </Tooltip>
        ))}
      </nav>

      {/* Expand button (collapsed only) */}
      {collapsed && (
        <div className="flex justify-center pt-2">
          <Tooltip delayDuration={100}>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCollapsed(false)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>Expand sidebar</TooltipContent>
          </Tooltip>
        </div>
      )}

      {/* User profile (expanded only) */}
      {!collapsed && (
        <div className="border-t border-border px-4 pt-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-semibold shrink-0">
              {currentUser.firstName[0]}{currentUser.lastName[0]}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{currentUser.firstName} {currentUser.lastName}</p>
              <p className="text-[10px] text-muted-foreground capitalize">{currentUser.role}</p>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
