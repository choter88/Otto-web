import { useEffect, useMemo, useState } from "react";
import PortalHeader from "../components/portal-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { BookOpenCheck, CheckCircle2, Download, Laptop, LifeBuoy, Monitor } from "lucide-react";
import { Link } from "wouter";

type DetectedPlatform = "mac" | "windows" | "unknown";
type DetectedMacArch = "arm64" | "x64" | "unknown";

function detectPlatform(): DetectedPlatform {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent || "";

  if (/Windows/i.test(ua)) return "windows";
  if (/Macintosh|Mac OS X|MacIntel/i.test(ua)) return "mac";
  return "unknown";
}

async function detectMacArch(): Promise<DetectedMacArch> {
  if (typeof navigator === "undefined") return "unknown";

  const uaData = (navigator as any).userAgentData;
  if (uaData?.getHighEntropyValues) {
    try {
      const values = await uaData.getHighEntropyValues(["architecture"]);
      const arch = String(values?.architecture || "").toLowerCase();
      if (arch.includes("arm")) return "arm64";
      if (arch.includes("x86")) return "x64";
    } catch {
      // Ignore and use UA fallback.
    }
  }

  const ua = navigator.userAgent || "";
  if (/arm64|aarch64/i.test(ua)) return "arm64";
  return "unknown";
}

function triggerInstallerDownload(href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const DOWNLOADS = [
  {
    id: "mac-arm64",
    label: "Download for Mac (Apple Silicon)",
    href: "/downloads/otto/otto-tracker-mac-arm64.dmg",
  },
  {
    id: "mac-x64",
    label: "Download for Mac (Intel)",
    href: "/downloads/otto/otto-tracker-mac-x64.dmg",
  },
  {
    id: "win-x64",
    label: "Download for Windows (x64)",
    href: "/downloads/otto/otto-tracker-win-x64.exe",
  },
] as const;

type DesktopDownload = (typeof DOWNLOADS)[number];

export default function GetOttoDesktop() {
  const { toast } = useToast();

  const [platform, setPlatform] = useState<DetectedPlatform>("unknown");
  const [macArch, setMacArch] = useState<DetectedMacArch>("unknown");

  useEffect(() => {
    const p = detectPlatform();
    setPlatform(p);
    if (p === "mac") {
      detectMacArch().then(setMacArch).catch(() => setMacArch("unknown"));
    }
  }, []);

  const primaryDownload = useMemo(() => {
    if (platform === "windows") return DOWNLOADS.find((d) => d.id === "win-x64")!;
    if (platform === "mac") {
      if (macArch === "x64") return DOWNLOADS.find((d) => d.id === "mac-x64")!;
      return DOWNLOADS.find((d) => d.id === "mac-arm64")!;
    }
    return DOWNLOADS.find((d) => d.id === "mac-arm64")!;
  }, [platform, macArch]);

  const otherDownloads = useMemo(
    () => DOWNLOADS.filter((d) => d.id !== primaryDownload.id),
    [primaryDownload.id],
  );

  function downloadInstaller(download: DesktopDownload) {
    triggerInstallerDownload(download.href);
    toast({ title: "Download started", description: `${download.label} is downloading.` });
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <PortalHeader />

      <div className="max-w-3xl mx-auto px-6 py-10 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white" data-testid="title-get-otto-desktop">
            Get Otto Desktop
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Download the installer for your office computer and follow the on-screen setup.
          </p>
        </div>

        {/* Download section */}
        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="h-5 w-5" />
              Download Otto Desktop
            </CardTitle>
            <CardDescription>Choose the installer that matches this computer.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
              onClick={() => downloadInstaller(primaryDownload)}
              data-testid="button-primary-download"
            >
              <Laptop className="h-4 w-4 mr-2" />
              {primaryDownload.label}
            </Button>

            <div className="text-sm text-gray-600 dark:text-gray-400">
              Detected device: <span className="font-medium">{platform === "mac" ? `Mac${macArch === "x64" ? " (Intel)" : ""}` : platform === "windows" ? "Windows" : "Unknown"}</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {otherDownloads.map((d) => (
                <Button
                  key={d.id}
                  variant="outline"
                  onClick={() => downloadInstaller(d)}
                  data-testid={`button-download-${d.id}`}
                >
                  {d.label}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* What to expect during setup */}
        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Monitor className="h-5 w-5" />
              What to expect
            </CardTitle>
            <CardDescription>The installer will walk you through everything. Here's a quick overview.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-4">
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900 text-xs font-semibold text-indigo-700 dark:text-indigo-300">1</span>
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">Run the installer</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Open the downloaded file and follow the on-screen prompts to install Otto Desktop.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900 text-xs font-semibold text-indigo-700 dark:text-indigo-300">2</span>
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">Choose Host or Client</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Pick <strong>Host</strong> for the main office computer (stays on during business hours), or <strong>Client</strong> for additional workstations.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900 text-xs font-semibold text-indigo-700 dark:text-indigo-300">3</span>
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">Sign in with your portal account</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">The app will ask you to sign in with the same email and password you use here. This links the desktop app to your office automatically.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="h-6 w-6 shrink-0 text-green-600 dark:text-green-400 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">You're all set</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Once setup completes, the Host computer checks in with the portal automatically. You can return to your dashboard to verify the connection.</p>
                </div>
              </li>
            </ol>
          </CardContent>
        </Card>

        {/* Setup and recovery guides */}
        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpenCheck className="h-5 w-5" />
              Guides
            </CardTitle>
            <CardDescription>Detailed walkthroughs for first-time setup and recovery scenarios.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                asChild
                data-testid="button-open-guide-install-setup"
              >
                <Link href="/get-desktop/install-setup">
                  <BookOpenCheck className="h-4 w-4 mr-2" />
                  Install &amp; Set Up Otto Desktop
                </Link>
              </Button>
              <Button
                variant="outline"
                asChild
                data-testid="button-open-guide-update-recover"
              >
                <Link href="/get-desktop/update-recover">
                  <LifeBuoy className="h-4 w-4 mr-2" />
                  Update/Replace Host &amp; Recover Data
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
