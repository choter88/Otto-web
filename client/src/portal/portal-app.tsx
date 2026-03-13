import { PortalAuthProvider, usePortalAuth } from "./hooks/use-portal-auth";
import { Router, Switch, Route, Redirect } from "wouter";
import PortalLanding from "./pages/portal-landing";
import PortalAuth from "./pages/portal-auth";
import PortalDashboard from "./pages/portal-dashboard";
import GetOttoDesktop from "./pages/get-otto-desktop";
import DesktopInstallSetupPage from "./pages/desktop-install-setup";
import DesktopUpdateRecoverPage from "./pages/desktop-update-recover";
import PortalBilling from "./pages/portal-billing";

function ProtectedDashboard() {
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

  return <PortalDashboard />;
}

function ProtectedGetOttoDesktop() {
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

  return <GetOttoDesktop />;
}

function ProtectedInstallSetupPage() {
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

  return <DesktopInstallSetupPage />;
}

function ProtectedUpdateRecoverPage() {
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

  return <DesktopUpdateRecoverPage />;
}

function ProtectedBilling() {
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

  return <PortalBilling />;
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
          <Route path="/dashboard" component={ProtectedDashboard} />
          <Route path="/get-desktop" component={ProtectedGetOttoDesktop} />
          <Route path="/get-desktop/install-setup" component={ProtectedInstallSetupPage} />
          <Route path="/get-desktop/update-recover" component={ProtectedUpdateRecoverPage} />
          <Route path="/billing" component={ProtectedBilling} />
          <Route>
            <Redirect to="/" />
          </Route>
        </Switch>
      </Router>
    </PortalAuthProvider>
  );
}
