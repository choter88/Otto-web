import { ReactNode, useMemo } from "react";
import { useLocation } from "wouter";
import { AlertTriangle, Download, LifeBuoy, Wrench } from "lucide-react";
import PortalHeader from "./portal-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type OnboardingPage = "install" | "recover";

type DesktopOnboardingShellProps = {
  activePage: OnboardingPage;
  title: string;
  description: string;
  children: ReactNode;
};

function withOfficeId(path: string, officeId: string | null): string {
  if (!officeId) return path;
  return `${path}?officeId=${encodeURIComponent(officeId)}`;
}

export function DesktopOnboardingShell({
  activePage,
  title,
  description,
  children,
}: DesktopOnboardingShellProps) {
  const [, setLocation] = useLocation();
  const officeId = useMemo(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("officeId");
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <PortalHeader />

      <main className="max-w-4xl mx-auto px-6 py-10 space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{title}</h1>
          <p className="text-gray-600 dark:text-gray-400">{description}</p>
          <div className="text-xs text-gray-500">
            {officeId ? `Office context: ${officeId}` : "No office selected. Use Get Otto Desktop to select an office first."}
          </div>
        </div>

        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setLocation(withOfficeId("/get-desktop", officeId))}
              data-testid="button-back-get-desktop"
            >
              <Download className="h-4 w-4 mr-2" />
              Back to Get Otto Desktop
            </Button>

            <Button
              variant={activePage === "install" ? "default" : "outline"}
              onClick={() => setLocation(withOfficeId("/get-desktop/install-setup", officeId))}
              data-testid="button-open-install-setup-guide"
            >
              <Wrench className="h-4 w-4 mr-2" />
              Install &amp; Set Up Otto Desktop
            </Button>

            <Button
              variant={activePage === "recover" ? "default" : "outline"}
              onClick={() => setLocation(withOfficeId("/get-desktop/update-recover", officeId))}
              data-testid="button-open-update-recover-guide"
            >
              <LifeBuoy className="h-4 w-4 mr-2" />
              Update/Replace Host &amp; Recover Data
            </Button>
          </CardContent>
        </Card>

        {children}
      </main>
    </div>
  );
}

export function DesktopOnboardingSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="text-sm text-gray-700 dark:text-gray-300">{children}</CardContent>
    </Card>
  );
}

export function DesktopOnboardingFaq() {
  return (
    <DesktopOnboardingSection title="FAQ">
      <div className="space-y-4">
        <div>
          <p className="font-semibold">1. &quot;Import snapshot&quot; vs &quot;Restore backup&quot;</p>
          <ul className="list-disc ml-5 mt-1 space-y-1">
            <li>Import snapshot: one-time migration from Otto Web to a fresh Host.</li>
            <li>Restore backup: recover or roll back Host data from a <code>.sqlite</code> or <code>.db</code> backup file.</li>
          </ul>
        </div>

        <div>
          <p className="font-semibold">2. &quot;Do Clients need reinstall after Host replacement?&quot;</p>
          <p className="mt-1">Usually no. Reconnect using File → Change Connection… with the new Host address and pairing code.</p>
        </div>

        <div>
          <p className="font-semibold">3. &quot;Do new users still need a Staff code?&quot;</p>
          <p className="mt-1">No. New users choose &quot;First time here?&quot; and then wait for Owner/Manager approval on the Host in Team.</p>
        </div>

        <div>
          <p className="font-semibold">4. &quot;Can users sign in with email?&quot;</p>
          <p className="mt-1">
            Primary flow is Login ID (password or PIN). Legacy users may still be able to use email + password during transition.
          </p>
        </div>
      </div>
    </DesktopOnboardingSection>
  );
}

export function RecoveryWarning() {
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2 text-sm dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
      <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
      <p>Restore operations replace current Host data. Confirm you have selected the correct backup file before proceeding.</p>
    </div>
  );
}
