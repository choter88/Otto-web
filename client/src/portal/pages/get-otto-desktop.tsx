import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import PortalHeader from "../components/portal-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { BookOpenCheck, Copy, Download, FileDown, Laptop, LifeBuoy, Monitor } from "lucide-react";
import { useLocation } from "wouter";

type PortalOffice = {
  id: string;
  name: string;
  status: "ACTIVE" | "DISABLED" | string;
};

type OfficeDetail = {
  office: PortalOffice;
  activationCode: string | null;
};

type DetectedPlatform = "mac" | "windows" | "unknown";
type DetectedMacArch = "arm64" | "x64" | "unknown";

async function portalFetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Request failed");
  }
  return res.json();
}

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
      // Ignore and fall back
    }
  }

  const ua = navigator.userAgent || "";
  if (/arm64|aarch64/i.test(ua)) return "arm64";

  // Most macOS browsers may report "Intel" even on Apple Silicon, so avoid guessing x64 here.
  return "unknown";
}

function triggerBrowserDownload(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();

  // Give the browser a tick to start reading the blob URL before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 0);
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

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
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
  const [, setLocation] = useLocation();
  const initialOfficeFromQuery = useMemo(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("officeId");
  }, []);

  const [selectedOfficeId, setSelectedOfficeId] = useState<string | null>(initialOfficeFromQuery);
  const [platform, setPlatform] = useState<DetectedPlatform>("unknown");
  const [macArch, setMacArch] = useState<DetectedMacArch>("unknown");

  useEffect(() => {
    const p = detectPlatform();
    setPlatform(p);
    if (p === "mac") {
      detectMacArch().then(setMacArch).catch(() => setMacArch("unknown"));
    }
  }, []);

  const officesQuery = useQuery<PortalOffice[]>({
    queryKey: ["/portal/api/offices"],
    queryFn: async () => portalFetchJson<PortalOffice[]>("/portal/api/offices"),
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    if (!selectedOfficeId && officesQuery.data && officesQuery.data.length === 1) {
      setSelectedOfficeId(officesQuery.data[0].id);
    }
  }, [officesQuery.data, selectedOfficeId]);

  useEffect(() => {
    if (!initialOfficeFromQuery || !officesQuery.data) return;
    const officeExists = officesQuery.data.some((office) => office.id === initialOfficeFromQuery);
    if (!officeExists && !selectedOfficeId && officesQuery.data.length > 0) {
      setSelectedOfficeId(officesQuery.data[0].id);
    }
  }, [initialOfficeFromQuery, officesQuery.data, selectedOfficeId]);

  const officeDetailQuery = useQuery<OfficeDetail>({
    queryKey: ["/portal/api/offices", selectedOfficeId],
    queryFn: async () => portalFetchJson<OfficeDetail>(`/portal/api/offices/${selectedOfficeId}`),
    enabled: Boolean(selectedOfficeId),
    staleTime: 30_000,
    retry: false,
  });

  const activationCode = officeDetailQuery.data?.activationCode || null;
  const office = officeDetailQuery.data?.office;
  const activationLink = activationCode
    ? `otto://activate?activationCode=${encodeURIComponent(activationCode)}`
    : null;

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

  async function copyToClipboard(value: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: "Copied", description: successMessage });
    } catch {
      toast({ title: "Copy failed", description: "Please copy manually.", variant: "destructive" });
    }
  }

  function routeWithOffice(path: string) {
    if (!selectedOfficeId) return path;
    return `${path}?officeId=${encodeURIComponent(selectedOfficeId)}`;
  }

  function downloadLicenseFile({
    filename = "otto-activation.otto-license",
    silent = false,
  }: {
    filename?: string;
    silent?: boolean;
  } = {}) {
    if (!activationCode || !office?.id) return;
    const issuedAt = new Date().toISOString();
    const payload = {
      format: "otto-license",
      version: 1,
      activationCode,
      issuedAt,
      officeId: office.id,
    };
    triggerBrowserDownload(filename, JSON.stringify(payload, null, 2));
    if (!silent) {
      toast({ title: "Downloaded", description: `License file saved as ${filename}` });
    }
  }

  function downloadInstallerPackage(download: DesktopDownload) {
    if (!activationCode || !office?.id) {
      toast({
        title: "Missing Activation Code",
        description: "Select an office with an activation code before downloading.",
        variant: "destructive",
      });
      return;
    }

    const officeSlug = slugify(office.name);
    const filename = officeSlug
      ? `otto-activation-${officeSlug}.otto-license`
      : "otto-activation.otto-license";

    downloadLicenseFile({ filename, silent: true });
    triggerInstallerDownload(download.href);

    toast({
      title: "Installer package started",
      description: "The installer and activation package were downloaded for this office.",
    });

    setLocation(routeWithOffice("/get-desktop/install-setup"));
  }

  const canShowSteps = Boolean(selectedOfficeId) && !officeDetailQuery.isLoading;
  const canDownloadPackage = canShowSteps && Boolean(activationCode);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <PortalHeader />

      <div className="max-w-3xl mx-auto px-6 py-10 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white" data-testid="title-get-otto-desktop">
            Get Otto Desktop
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Simple install and activation for your office — no patient data is stored in the cloud.
          </p>
        </div>

        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Monitor className="h-5 w-5" />
              Choose Office
            </CardTitle>
            <CardDescription>Select the office to activate on the Host computer.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {officesQuery.isLoading ? (
              <p className="text-sm text-gray-500">Loading offices…</p>
            ) : officesQuery.data?.length ? (
              <div className="space-y-1.5">
                <Label htmlFor="select-office">Office</Label>
                <Select value={selectedOfficeId ?? ""} onValueChange={(v) => setSelectedOfficeId(v)}>
                  <SelectTrigger id="select-office" data-testid="select-office">
                    <SelectValue placeholder="Select an office" />
                  </SelectTrigger>
                  <SelectContent>
                    {officesQuery.data.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  No office found for your account yet.
                </p>
                <Button onClick={() => setLocation("/dashboard")} data-testid="button-go-dashboard">
                  Go to Dashboard
                </Button>
              </div>
            )}

            {officeDetailQuery.isLoading && selectedOfficeId && (
              <p className="text-sm text-gray-500">Loading office details…</p>
            )}

            {office && office.status !== "ACTIVE" && (
              <div className="text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-900 rounded-md px-3 py-2">
                This office is currently <span className="font-semibold">{office.status}</span>. Activation may be disabled.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="h-5 w-5" />
              Step 1: Download installer + activation package
            </CardTitle>
            <CardDescription>
              Download the right release for this device. The download flow also saves an activation <code>.otto-license</code> package for the selected office.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch gap-3">
              <Button
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                disabled={!canDownloadPackage}
                onClick={() => downloadInstallerPackage(primaryDownload)}
                data-testid="button-primary-download"
              >
                <Laptop className="h-4 w-4 mr-2" />
                {primaryDownload.label}
                <span className="ml-2 text-xs rounded border border-indigo-300 px-1.5 py-0.5">+ Activation Package</span>
              </Button>
            </div>

            <div className="text-sm text-gray-600 dark:text-gray-400">
              Detected device:{" "}
              <span className="font-medium">
                {platform === "mac" ? `Mac${macArch === "x64" ? " (Intel)" : ""}` : platform === "windows" ? "Windows" : "Unknown"}
              </span>
              {platform === "mac" && macArch === "unknown" && (
                <span className="ml-2">(If you have an Intel Mac, use the Intel download below.)</span>
              )}
            </div>

            {!activationCode && canShowSteps && (
              <div className="text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-900 rounded-md px-3 py-2">
                This office currently has no activation code. Regenerate one from the dashboard before downloading a package.
              </div>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100">Other downloads</p>
              <div className="flex flex-col sm:flex-row gap-2">
                {otherDownloads.map((d) => (
                  <Button
                    key={d.id}
                    variant="outline"
                    disabled={!canDownloadPackage}
                    onClick={() => downloadInstallerPackage(d)}
                    data-testid={`button-download-${d.id}`}
                  >
                    {d.label}
                  </Button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Monitor className="h-5 w-5" />
              Step 2: Activate (no typing)
            </CardTitle>
            <CardDescription>Click once to open Otto and prefill your Activation Code.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                className="bg-green-600 hover:bg-green-700 text-white"
                disabled={!canShowSteps || !activationLink}
                asChild={Boolean(activationLink)}
                data-testid="button-activate-otto"
              >
                {activationLink ? (
                  <a href={activationLink} rel="noopener">
                    Activate Otto
                  </a>
                ) : (
                  <span>Activate Otto</span>
                )}
              </Button>

              <Button
                variant="outline"
                disabled={!canShowSteps || !activationLink}
                onClick={() => activationLink && copyToClipboard(activationLink, "Activation link copied")}
                data-testid="button-copy-activation-link"
              >
                <Copy className="h-4 w-4 mr-2" />
                Copy activation link
              </Button>
            </div>

            <p className="text-sm text-gray-600 dark:text-gray-400">
              If Otto isn&apos;t installed yet, install it first, then click Activate.
            </p>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileDown className="h-5 w-5" />
              Step 3: Backup options
            </CardTitle>
            <CardDescription>If Activate doesn&apos;t work, use one of these options.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                variant="outline"
                disabled={!canShowSteps || !activationCode}
                onClick={() => downloadLicenseFile()}
                data-testid="button-download-license-file"
              >
                <FileDown className="h-4 w-4 mr-2" />
                Download license file
              </Button>
              <Button
                variant="outline"
                disabled={!canShowSteps || !activationCode}
                onClick={() => activationCode && copyToClipboard(activationCode, "Activation code copied")}
                data-testid="button-copy-activation-code"
              >
                <Copy className="h-4 w-4 mr-2" />
                Copy Activation Code
              </Button>
            </div>

            <div className="space-y-2">
              <Label htmlFor="activation-code">Activation Code (last resort)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="activation-code"
                  value={activationCode ?? ""}
                  readOnly
                  className="font-mono"
                  placeholder={canShowSteps ? "No activation code found" : "Select an office first"}
                  data-testid="input-activation-code"
                />
                <Button
                  variant="outline"
                  size="icon"
                  disabled={!canShowSteps || !activationCode}
                  onClick={() => activationCode && copyToClipboard(activationCode, "Activation code copied")}
                  data-testid="button-copy-activation-code-icon"
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-gray-500">
                Keep this code private. It&apos;s not patient data, but it activates your license.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpenCheck className="h-5 w-5" />
              Step 4: Follow onboarding guides
            </CardTitle>
            <CardDescription>
              Continue with the two full web guides for setup, recovery, and Host replacement.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-sm text-gray-600 dark:text-gray-400">
              Use these pages on the Host computer and share with your team for consistent onboarding.
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => setLocation(routeWithOffice("/get-desktop/install-setup"))}
                data-testid="button-open-guide-install-setup"
              >
                <BookOpenCheck className="h-4 w-4 mr-2" />
                Install &amp; Set Up Otto Desktop
              </Button>
              <Button
                variant="outline"
                onClick={() => setLocation(routeWithOffice("/get-desktop/update-recover"))}
                data-testid="button-open-guide-update-recover"
              >
                <LifeBuoy className="h-4 w-4 mr-2" />
                Update/Replace Host &amp; Recover Data
              </Button>
            </div>
            <div className="text-xs text-gray-500">
              Reassurance: No patient data is stored in the cloud.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
