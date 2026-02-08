import { PortalAuthProvider, usePortalAuth } from "./hooks/use-portal-auth";
import PortalAuth from "./pages/portal-auth";
import PortalDashboard from "./pages/portal-dashboard";

function PortalContent() {
  const { user, isLoading } = usePortalAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <PortalAuth />;
  }

  return <PortalDashboard />;
}

export default function PortalApp() {
  return (
    <PortalAuthProvider>
      <PortalContent />
    </PortalAuthProvider>
  );
}
