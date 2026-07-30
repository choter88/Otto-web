import { useState } from "react";
import { PortalAuthProvider, usePortalAuth } from "./hooks/use-portal-auth";
import { Router, Switch, Route, Redirect } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getCsrfHeader } from "@/lib/queryClient";
import { AlertTriangle, Mail, X } from "lucide-react";
import { Link } from "wouter";
import PortalLanding from "./pages/portal-landing";
import PortalAuth from "./pages/portal-auth";
import PortalDashboard from "./pages/portal-dashboard";
import GetOttoDesktop from "./pages/get-otto-desktop";
import DesktopInstallSetupPage from "./pages/desktop-install-setup";
import DesktopUpdateRecoverPage from "./pages/desktop-update-recover";
import PortalBilling from "./pages/portal-billing";
import PortalVerifyEmail from "./pages/portal-verify-email";
import PortalSuperAdmin from "./pages/portal-super-admin";
import PortalSecurity from "./pages/portal-security";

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
 * Soft email verification nudge — shown until the user verifies their email.
 * Does not block access; just prompts action.
 */
function EmailVerificationBanner() {
  const { user } = usePortalAuth();
  const queryClient = useQueryClient();
  const [dismissed, setDismissed] = useState(false);
  const [sent, setSent] = useState(false);

  const resendMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/portal/api/auth/resend-verification", {
        method: "POST",
        credentials: "include",
        headers: getCsrfHeader(document.cookie),
      });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.alreadyVerified) {
        queryClient.invalidateQueries({ queryKey: ["/portal/api/auth/session"] });
      } else {
        setSent(true);
      }
    },
  });

  if (!user || user.emailVerified || dismissed) return null;

  return (
    <div
      className="bg-amber-50 dark:bg-amber-950 border-b border-amber-200 dark:border-amber-800 px-4 py-3"
      data-testid="banner-email-verification"
    >
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Mail className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <p className="text-sm text-amber-800 dark:text-amber-200 truncate">
            {sent
              ? "Verification email sent — check your inbox."
              : "Please verify your email address to confirm your account."}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!sent && (
            <button
              onClick={() => resendMutation.mutate()}
              disabled={resendMutation.isPending}
              className="text-sm font-medium text-amber-700 dark:text-amber-300 hover:underline disabled:opacity-50"
              data-testid="button-resend-verification-email"
            >
              {resendMutation.isPending ? "Sending…" : "Resend email"}
            </button>
          )}
          <button
            onClick={() => setDismissed(true)}
            className="text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-200 p-1"
            aria-label="Dismiss"
            data-testid="button-dismiss-verification-banner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * super_admins are 403'd from privileged routes until MFA is enrolled
 * (A6, 164.312(d)) — point them at /security rather than letting them
 * discover it as a wall of failed requests.
 */
function MfaEnrollmentBanner() {
  const { user } = usePortalAuth();
  if (!user?.isSuperAdmin || user.mfaEnabled) return null;

  return (
    <div
      className="bg-red-50 dark:bg-red-950 border-b border-red-200 dark:border-red-800 px-4 py-3"
      data-testid="banner-mfa-enrollment"
    >
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm text-red-800 dark:text-red-200 truncate">
            Two-factor authentication is required for admin accounts. Admin tools stay locked until you set it up.
          </p>
        </div>
        <Link
          href="/security"
          className="text-sm font-medium text-red-700 dark:text-red-300 hover:underline shrink-0"
          data-testid="link-setup-mfa"
        >
          Set up now
        </Link>
      </div>
    </div>
  );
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
        <MfaEnrollmentBanner />
        <EmailVerificationBanner />
        <Switch>
          <Route path="/" component={PortalLanding} />
          <Route path="/login">
            <PortalAuth mode="login" />
          </Route>
          <Route path="/signup">
            <PortalAuth mode="signup" />
          </Route>
          {/* verify-email: accessible without being logged in */}
          <Route path="/verify-email" component={PortalVerifyEmail} />
          {/* /billing is outside LicenseGate so disabled users can still reach it */}
          <Route path="/billing">
            <ProtectedRoute><PortalBilling /></ProtectedRoute>
          </Route>
          <Route path="/super-admin">
            <ProtectedRoute><PortalSuperAdmin /></ProtectedRoute>
          </Route>
          <Route path="/security">
            <ProtectedRoute><PortalSecurity /></ProtectedRoute>
          </Route>
          <Route path="/dashboard">
            <ProtectedRoute><LicenseGate><PortalDashboard /></LicenseGate></ProtectedRoute>
          </Route>
          {/* /get-desktop is public — the installer has no credentials; auth happens inside the app */}
          <Route path="/get-desktop" component={GetOttoDesktop} />
          <Route path="/get-desktop/install-setup" component={DesktopInstallSetupPage} />
          <Route path="/get-desktop/update-recover" component={DesktopUpdateRecoverPage} />
          <Route>
            <Redirect to="/" />
          </Route>
        </Switch>
      </Router>
    </PortalAuthProvider>
  );
}
