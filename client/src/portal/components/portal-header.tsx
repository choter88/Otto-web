import { usePortalAuth } from "../hooks/use-portal-auth";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { Download } from "lucide-react";
import logoSymbol from "../assets/logo-symbol.png";

export default function PortalHeader() {
  const { user, logout } = usePortalAuth();

  return (
    <header className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 sticky top-0 z-50" data-testid="portal-header">
      <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
          data-testid="link-portal-home"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 bg-white p-1 dark:border-gray-700 dark:bg-gray-900">
            <img
              src={logoSymbol}
              alt="Otto logo"
              className="h-full w-full object-contain"
              data-testid="image-header-logo"
            />
          </span>
          <span className="text-xl font-bold text-gray-900 dark:text-white">Otto</span>
        </Link>

        <nav className="flex items-center gap-3">
          {user ? (
            <>
              <span className="text-sm text-gray-600 dark:text-gray-400" data-testid="text-header-user-email">
                {user.email}
              </span>
              <Button variant="ghost" size="sm" asChild data-testid="link-header-get-desktop">
                <Link href="/get-desktop">
                  <Download className="h-4 w-4 mr-2" />
                  Get Otto Desktop
                </Link>
              </Button>
              <Button variant="ghost" size="sm" asChild data-testid="link-header-dashboard">
                <Link href="/dashboard">Dashboard</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild data-testid="link-header-billing">
                <Link href="/billing">Billing</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild data-testid="link-header-security">
                <Link href="/security">Security</Link>
              </Button>
              {user.isSuperAdmin && (
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  data-testid="link-header-super-admin"
                  className="text-indigo-600 dark:text-indigo-400"
                >
                  <Link href="/super-admin">Admin</Link>
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={logout}
                data-testid="button-header-logout"
              >
                Sign Out
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild data-testid="link-header-signin">
                <Link href="/login">Sign In</Link>
              </Button>
              <Button
                size="sm"
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                asChild
                data-testid="link-header-get-started"
              >
                <Link href="/signup">Get Started</Link>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
