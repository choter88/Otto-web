import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Redirect } from "wouter";
import Sidebar from "@/components/sidebar";
import JobsTable from "@/components/jobs-table";
import PastJobs from "@/components/past-jobs";
import OverdueJobs from "@/components/overdue-jobs";
import TeamPage from "@/components/team-page";
import NotificationRules from "@/components/notification-rules";
import AnalyticsDashboard from "@/components/analytics-dashboard";
import NotificationBell from "@/components/notification-bell";
import SettingsModal from "@/components/settings-modal";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { Search, ChevronDown, Briefcase, CheckCircle, AlertTriangle, Clock, Settings } from "lucide-react";
import type { Job, ArchivedJob, Office } from "@shared/schema";

export default function Dashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Redirect to office setup if no office
  if (user && !user.officeId) {
    return <Redirect to="/office-setup" />;
  }

  // Fetch jobs data
  const { data: jobs = [], isLoading: jobsLoading } = useQuery<Job[]>({
    queryKey: ["/api/jobs"],
    enabled: !!user?.officeId,
  });

  const { data: archivedJobs = [], refetch: refetchArchived } = useQuery<ArchivedJob[]>({
    queryKey: ["/api/jobs/archived"],
    enabled: !!user?.officeId,
    refetchOnMount: true,
  });

  const { data: overdueJobs = [] } = useQuery<any[]>({
    queryKey: ["/api/jobs/overdue"],
    enabled: !!user?.officeId,
  });

  const { data: office } = useQuery<Office>({
    queryKey: ["/api/offices", user?.officeId],
    enabled: !!user?.officeId,
  });

  // Calculate stats
  const activeJobsCount = jobs.length;
  const completedTodayCount = archivedJobs.filter((job: any) => {
    const today = new Date().toDateString();
    return job.archivedAt && new Date(job.archivedAt).toDateString() === today;
  }).length;
  const overdueCount = overdueJobs.length;
  const avgCompletion = "4.2d"; // This would be calculated from historical data

  const renderTabContent = () => {
    switch (activeTab) {
      case "all":
        return <JobsTable jobs={jobs} loading={jobsLoading} searchQuery={searchQuery} />;
      case "past":
        return <PastJobs jobs={archivedJobs} searchQuery={searchQuery} />;
      case "overdue":
        return <OverdueJobs jobs={overdueJobs} searchQuery={searchQuery} />;
      case "analytics":
        return <AnalyticsDashboard />;
      case "team":
        return <TeamPage />;
      case "settings":
        return <NotificationRules />;
      default:
        return <JobsTable jobs={jobs} loading={jobsLoading} searchQuery={searchQuery} />;
    }
  };

  return (
    <div className="flex h-screen bg-background">
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} />
      
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-card border-b border-border px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground" data-testid="text-dashboard-title">
              {activeTab === "all" && "Dashboard"}
              {activeTab === "past" && "Past Jobs"}
              {activeTab === "overdue" && "Overdue Jobs"}
              {activeTab === "analytics" && "Analytics"}
              {activeTab === "team" && "Team"}
              {activeTab === "settings" && "Settings"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {activeTab === "all" && "Manage your jobs and orders"}
              {activeTab === "past" && "View archived completed and cancelled jobs"}
              {activeTab === "overdue" && "Jobs that need immediate attention"}
              {activeTab === "analytics" && "Track performance and insights"}
              {activeTab === "team" && "Manage office members and join requests"}
              {activeTab === "settings" && "Configure notification rules and preferences"}
            </p>
          </div>

          <div className="flex items-center gap-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search jobs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 w-64"
                data-testid="input-search"
              />
            </div>

            {/* Notifications */}
            <NotificationBell />

            {/* Settings */}
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => setSettingsOpen(true)}
              data-testid="button-open-settings"
            >
              <Settings className="h-5 w-5" />
            </Button>

            {/* User Menu */}
            <Button variant="ghost" className="flex items-center gap-2" data-testid="button-user-menu">
              <div className="w-8 h-8 bg-primary/20 rounded-full flex items-center justify-center text-primary font-semibold text-sm">
                {user?.firstName?.[0]}{user?.lastName?.[0]}
              </div>
              <ChevronDown className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "all" && (
            /* Stats Cards */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
              <Card data-testid="card-active-jobs">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-muted-foreground">Active Jobs</p>
                    <Briefcase className="h-4 w-4 text-primary" />
                  </div>
                  <p className="text-3xl font-bold text-foreground" data-testid="text-active-count">
                    {activeJobsCount}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    <span className="text-success">↗ 12%</span> from last week
                  </p>
                </CardContent>
              </Card>

              <Card data-testid="card-completed-today">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-muted-foreground">Completed Today</p>
                    <CheckCircle className="h-4 w-4 text-success" />
                  </div>
                  <p className="text-3xl font-bold text-foreground" data-testid="text-completed-count">
                    {completedTodayCount}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    <span className="text-success">↗ 5%</span> from yesterday
                  </p>
                </CardContent>
              </Card>

              <Card data-testid="card-overdue">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-muted-foreground">Overdue</p>
                    <AlertTriangle className="h-4 w-4 text-warning" />
                  </div>
                  <p className="text-3xl font-bold text-foreground" data-testid="text-overdue-count">
                    {overdueCount}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    <span className="text-destructive">↓ Needs attention</span>
                  </p>
                </CardContent>
              </Card>

              <Card data-testid="card-avg-completion">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-muted-foreground">Avg. Completion</p>
                    <Clock className="h-4 w-4 text-info" />
                  </div>
                  <p className="text-3xl font-bold text-foreground" data-testid="text-avg-completion">
                    {avgCompletion}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    <span className="text-success">↗ 8%</span> faster
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Tab Content */}
          {renderTabContent()}
        </div>
      </main>

      {/* Settings Modal */}
      <SettingsModal open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}
