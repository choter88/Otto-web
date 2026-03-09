import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import PortalHeader from "../components/portal-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { BookOpenCheck, Copy, Download, KeyRound, Laptop, Link2, LifeBuoy, Monitor, ShieldAlert } from "lucide-react";
import { useLocation } from "wouter";

type PortalOffice = {
  id: string;
  name: string;
  status: "ACTIVE" | "DISABLED" | string;
};

type OfficeDetail = {
  office: PortalOffice;
  latestClaim: {
    id: string;
    tokenLast4: string;
    status: "issued" | "consumed" | "expired" | "revoked";
    purpose: "host_setup" | "host_replace";
    expiresAt: string;
    consumedAt: string | null;
    createdAt: string;
  } | null;
  host: {
    installationId: string;
    hostFingerprint256: string;
    activatedAt: string;
    lastCheckinAt: string | null;
    appVersion: string | null;
    lastSeenIp: string | null;
  } | null;
};

type ClaimIssueResponse = {
  officeId: string;
  claimCode: string;
  tokenLast4: string;
  expiresAt: string;
  singleUse: boolean;
};

type DetectedPlatform = "mac" | "windows" | "unknown";
type DetectedMacArch = "arm64" | "x64" | "unknown";

async function portalFetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data as T;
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

function formatDate(dateStr: string | null) {
  if (!dateStr) return "Never";
  return new Date(dateStr).toLocaleString();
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

function hasValidPendingClaim(latestClaim: OfficeDetail["latestClaim"]): boolean {
  if (!latestClaim) return false;
  if (latestClaim.status !== "issued") return false;
  return new Date(latestClaim.expiresAt).getTime() > Date.now();
}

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
  const [freshClaim, setFreshClaim] = useState<ClaimIssueResponse | null>(null);
  const autoGenerateAttempted = useRef(false);

  useEffect(() => {
    const p = detectPlatform();
    setPlatform(p);
    if (p === "mac") {
      detectMacArch().then(setMacArch).catch(() => setMacArch("unknown"));
    }
  }, []);

  // Reset auto-generate flag when office changes
  useEffect(() => {
    autoGenerateAttempted.current = false;
    setFreshClaim(null);
  }, [selectedOfficeId]);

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

  const officeDetailQuery = useQuery<OfficeDetail>({
    queryKey: ["/portal/api/offices", selectedOfficeId],
    queryFn: async () => portalFetchJson<OfficeDetail>(`/portal/api/offices/${selectedOfficeId}`),
    enabled: Boolean(selectedOfficeId),
    staleTime: 30_000,
    retry: false,
  });

  const generateClaimMutation = useMutation({
    mutationFn: async () => {
      if (!selectedOfficeId) throw new Error("Select an office first");
      return portalFetchJson<ClaimIssueResponse>("/portal/api/desktop/claims", {
        method: "POST",
        body: JSON.stringify({ officeId: selectedOfficeId }),
      });
    },
    onSuccess: (data) => {
      setFreshClaim(data);
      officeDetailQuery.refetch();
      toast({ title: "Claim code generated" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Auto-generate claim when office has no active host and no valid pending claim
  useEffect(() => {
    if (autoGenerateAttempted.current) return;
    if (!officeDetailQuery.data) return;
    if (officeDetailQuery.data.host) return; // has active host
    if (hasValidPendingClaim(officeDetailQuery.data.latestClaim)) return; // already has valid claim
    if (freshClaim) return;
    if (generateClaimMutation.isPending) return;

    autoGenerateAttempted.current = true;
    generateClaimMutation.mutate();
  }, [officeDetailQuery.data, freshClaim, generateClaimMutation.isPending]);

  const office = officeDetailQuery.data?.office;
  const activeHost = officeDetailQuery.data?.host;
  const latestClaim = officeDetailQuery.data?.latestClaim;
  const claimCode = freshClaim?.claimCode ?? null;

  const setupLink = claimCode
    ? `otto-desktop://activate?code=${encodeURIComponent(claimCode)}`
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

  function routeWithOffice(path: string) {
    if (!selectedOfficeId) return path;
    return `${path}?officeId=${encodeURIComponent(selectedOfficeId)}`;
  }

  async function copyToClipboard(value: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: "Copied", description: successMessage });
    } catch {
      toast({ title: "Copy failed", description: "Please copy manually.", variant: "destructive" });
    }
  }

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
            Set up Host computer
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Copy the claim code, download Otto Desktop, then paste the code when prompted.
          </p>
        </div>

        {/* Office selector — only shown when user has multiple offices */}
        {officesQuery.isLoading ? (
          <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
            <CardContent className="py-5">
              <p className="text-sm text-gray-500">Loading offices…</p>
            </CardContent>
          </Card>
        ) : !officesQuery.data?.length ? (
          <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
            <CardContent className="text-center py-8">
              <Monitor className="h-8 w-8 mx-auto text-gray-400 mb-3" />
              <p className="text-gray-600 dark:text-gray-400 mb-3">You need to create an office before setting up a Host computer.</p>
              <Button onClick={() => setLocation("/dashboard")} data-testid="button-go-dashboard">
                Create an Office
              </Button>
            </CardContent>
          </Card>
        ) : officesQuery.data.length > 1 ? (
          <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-5 w-5" />
                Select office
              </CardTitle>
              <CardDescription>Choose which office to activate.</CardDescription>
            </CardHeader>
            <CardContent>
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
              {office && office.status !== "ACTIVE" && (
                <div className="mt-3 text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-900 rounded-md px-3 py-2">
                  This office is currently <span className="font-semibold">{office.status}</span>. Activation may be disabled.
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          /* Single office — show name inline instead of a selector */
          <>
            {office && (
              <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Monitor className="h-4 w-4" />
                Setting up: <span className="font-semibold text-gray-900 dark:text-white">{office.name}</span>
              </div>
            )}
            {office && office.status !== "ACTIVE" && (
              <div className="text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-900 rounded-md px-3 py-2">
                This office is currently <span className="font-semibold">{office.status}</span>. Activation may be disabled.
              </div>
            )}
          </>
        )}

        {/* Active host guard */}
        {activeHost && (
          <Card className="bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-900">
            <CardContent className="py-5">
              <div className="flex items-start gap-3">
                <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-amber-800 dark:text-amber-200">This office already has an active Host computer</p>
                  <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                    To activate new hardware, use the <strong>Replace Host computer</strong> option on your dashboard first. This will deactivate the current Host and issue a recovery code.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setLocation("/dashboard")}
                    data-testid="button-go-dashboard-replace"
                  >
                    Go to Dashboard
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 1: Claim code (auto-generated, shown first) */}
        {!activeHost && (
          <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5" />
                Step 1: Claim code
              </CardTitle>
              <CardDescription>A single-use claim code for this office. It expires in 24 hours.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {claimCode ? (
                <div className="rounded-md border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 space-y-3" data-testid="card-generated-claim">
                  <code className="block font-mono text-2xl font-bold tracking-wider text-center text-gray-900 dark:text-white">
                    {claimCode}
                  </code>
                  <p className="text-xs text-gray-500 text-center">Expires: {freshClaim ? formatDate(freshClaim.expiresAt) : "24 hours"}</p>
                  <div className="flex flex-col sm:flex-row gap-2 justify-center">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(claimCode, "Claim code copied")}
                      data-testid="button-copy-claim"
                    >
                      <Copy className="h-4 w-4 mr-2" />
                      Copy Code
                    </Button>
                    {setupLink && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copyToClipboard(setupLink, "Setup link copied")}
                        data-testid="button-copy-setup-link"
                      >
                        <Link2 className="h-4 w-4 mr-2" />
                        Copy Setup Link
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-amber-700 dark:text-amber-300 text-center">
                    This code is single-use and will not be shown again after you leave this page.
                  </p>
                </div>
              ) : generateClaimMutation.isPending ? (
                <p className="text-sm text-gray-500">Generating claim code...</p>
              ) : (
                <>
                  <Button
                    className="bg-indigo-600 hover:bg-indigo-700 text-white"
                    disabled={!selectedOfficeId || generateClaimMutation.isPending}
                    onClick={() => generateClaimMutation.mutate()}
                    data-testid="button-generate-claim"
                  >
                    Generate Claim Code
                  </Button>

                  {latestClaim && (
                    <p className="text-xs text-gray-500">
                      Last code: ····{latestClaim.tokenLast4} ({latestClaim.status})
                      {latestClaim.status === "issued" ? `, expires ${formatDate(latestClaim.expiresAt)}` : ""}
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* Step 2: Download */}
        {!activeHost && (
          <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Download className="h-5 w-5" />
                Step 2: Download Otto Desktop
              </CardTitle>
              <CardDescription>Choose the installer for this device.</CardDescription>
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
        )}

        {/* Step 3: Activate instructions */}
        {!activeHost && (
          <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-5 w-5" />
                Step 3: Activate on Host computer
              </CardTitle>
              <CardDescription>
                Open Otto Desktop on the Host computer. Enter the claim code when prompted to activate this office.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="text-sm text-gray-600 dark:text-gray-400 list-decimal pl-5 space-y-1">
                <li>Open the installer you downloaded and follow the on-screen prompts.</li>
                <li>When Otto Desktop asks for a claim code, paste the code from Step 1.</li>
                <li>Once activated, the Host computer will check in with the portal automatically.</li>
              </ol>
            </CardContent>
          </Card>
        )}

        {/* Setup and recovery guides */}
        <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpenCheck className="h-5 w-5" />
              Setup and recovery guides
            </CardTitle>
            <CardDescription>Open the detailed desktop onboarding and recovery pages.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
