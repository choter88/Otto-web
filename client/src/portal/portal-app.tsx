import { PortalAuthProvider, usePortalAuth } from "./hooks/use-portal-auth";
import { Router, Switch, Route, Redirect } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Link } from "wouter";
import PortalLanding from "./pages/portal-landing";
import PortalAuth from "./pages/portal-auth";
import PortalDashboard from "./pages/portal-dashboard";
import GetOttoDesktop from "./pages/get-otto-desktop";
import DesktopInstallSetupPage from "./pages/desktop-install-setup";
import DesktopUpdateRecoverPage from "./pages/desktop-update-recover";
import PortalBilling from "./pages/portal-billing";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = usePortalAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <Redirect to="/login" />;
  }

  return <>{children}</>;
}

/**
 * Wraps a protected route and blocks access when the office license is DISABLED.
 * The /billing route is excluded so users can always reach billing to fix the issue.
 */
function LicenseGate({ children }: { children: React.ReactNode }) {
  const { user } = usePortalAuth();

  const officesQuery = useQuery<Array<{ status: string; name: string }>>({
    queryKey: ["/portal/api/offices"],
    queryFn: async () => {
      const res = await fetch("/portal/api/offices", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!user,
    staleTime: 60_000,
  });

  const office = officesQuery.data?.[0];
  const isDisabled = office?.status === "DISABLED";

  if (isDisabled) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-8">
        <div className="max-w-md w-full bg-white rounded-xl border border-gray-200 shadow-sm p-8 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-red-500" />
            </div>
          </div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Subscription Required</h1>
          <p className="text-gray-500 text-sm mb-6">
            Your Otto license is inactive. Subscribe or reactivate your plan to access your dashboard.
          </p>
          <Link
            href="/billing"
            className="inline-flex items-center justify-center w-full px-4 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
            data-testid="link-go-to-billing"
          >
            Go to Billing
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export default function PortalApp() {
  return (
    <PortalAuthProvider>
      <Router base="/portal">
        <Switch>
          <Route path="/" component={PortalLanding} />
          <Route path="/login">
            <PortalAuth mode="login" />
          </Route>
          <Route path="/signup">
            <PortalAuth mode="signup" />
          </Route>
          {/* /billing is outside LicenseGate so disabled users can still reach it */}
          <Route path="/billing">
            <ProtectedRoute><PortalBilling /></ProtectedRoute>
          </Route>
          <Route path="/dashboard">
            <ProtectedRoute><LicenseGate><PortalDashboard /></LicenseGate></ProtectedRoute>
          </Route>
          <Route path="/get-desktop">
            <ProtectedRoute><LicenseGate><GetOttoDesktop /></LicenseGate></ProtectedRoute>
          </Route>
          <Route path="/get-desktop/install-setup">
            <ProtectedRoute><LicenseGate><DesktopInstallSetupPage /></LicenseGate></ProtectedRoute>
          </Route>
          <Route path="/get-desktop/update-recover">
            <ProtectedRoute><LicenseGate><DesktopUpdateRecoverPage /></LicenseGate></ProtectedRoute>
          </Route>
          <Route>
            <Redirect to="/" />
          </Route>
        </Switch>
      </Router>
    </PortalAuthProvider>
  );
}
