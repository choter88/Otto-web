import { useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { usePortalAuth } from "../hooks/use-portal-auth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Copy, Download, LogOut, Plus, Building2, RefreshCw, Power, Monitor, Clock, CheckCircle2, XCircle, AlertTriangle, UserCheck, UserPlus, Trash2, RotateCcw, Users, Shield } from "lucide-react";

type PortalOffice = {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string | null;
  status: string;
  createdAt: string;
};

type OfficeAdmin = {
  id: string;
  userId: string;
  email: string;
  role: string;
  createdAt: string;
};

type OfficeDetail = {
  office: PortalOffice;
  activationCode: string | null;
  host: {
    installationId: string;
    hostFingerprint256: string;
    activatedAt: string;
    lastCheckinAt: string | null;
    appVersion: string | null;
    lastSeenIp: string | null;
  } | null;
  admins: OfficeAdmin[];
  currentAdminRole: string;
};

type PortalAccessRequest = {
  id: string;
  userId: string;
  email: string;
  status: string;
  requestedAt: string;
};

async function portalFetch(url: string, options?: RequestInit) {
  const res = await fetch(url, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  return res;
}

const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA",
  "HI","ID","IL","IN","IA","KS","KY","LA","ME","MD",
  "MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC",
  "SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC",
];

function autoCapitalize(value: string): string {
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatUSPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 0) return "";
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
}

function CreateOfficeForm({ onCreated }: { onCreated: (officeId: string) => void }) {
  const [name, setName] = useState("");
  const [street, setStreet] = useState("");
  const [suite, setSuite] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const { toast } = useToast();

  function buildAddress(): string {
    let addr = street;
    if (suite.trim()) addr += `, ${suite.trim()}`;
    addr += `, ${city}, ${state} ${zip}`;
    return addr;
  }

  const isFormValid = name.trim().length >= 2 &&
    street.trim().length >= 3 &&
    city.trim().length >= 2 &&
    state.length === 2 &&
    /^\d{5}(-\d{4})?$/.test(zip.trim()) &&
    phone.replace(/\D/g, "").length === 10;

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await portalFetch("/portal/api/offices", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          address: buildAddress(),
          phone: phone.trim(),
          email: email.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create office");
      }
      return res.json();
    },
    onSuccess: (office: PortalOffice) => {
      toast({ title: "Office created successfully" });
      setName(""); setStreet(""); setSuite(""); setCity("");
      setState(""); setZip(""); setPhone(""); setEmail("");
      onCreated(office.id);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Plus className="h-5 w-5" />
          Create Office
        </CardTitle>
        <CardDescription>Register an office to manage its desktop license and activation</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(e) => { e.preventDefault(); if (isFormValid) createMutation.mutate(); }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="office-name">Office Name *</Label>
            <Input
              id="office-name"
              placeholder="Eye Care Associates"
              value={name}
              onChange={(e) => setName(autoCapitalize(e.target.value))}
              required
              data-testid="input-office-name"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="office-street">Street Address *</Label>
            <Input
              id="office-street"
              placeholder="123 Main Street"
              value={street}
              onChange={(e) => setStreet(autoCapitalize(e.target.value))}
              required
              data-testid="input-office-street"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="office-suite">Suite / Unit</Label>
            <Input
              id="office-suite"
              placeholder="Suite 200"
              value={suite}
              onChange={(e) => setSuite(autoCapitalize(e.target.value))}
              data-testid="input-office-suite"
            />
          </div>

          <div className="grid grid-cols-6 gap-3">
            <div className="col-span-3 space-y-1.5">
              <Label htmlFor="office-city">City *</Label>
              <Input
                id="office-city"
                placeholder="Springfield"
                value={city}
                onChange={(e) => setCity(autoCapitalize(e.target.value))}
                required
                data-testid="input-office-city"
              />
            </div>

            <div className="col-span-1 space-y-1.5">
              <Label htmlFor="office-state">State *</Label>
              <Select value={state} onValueChange={setState}>
                <SelectTrigger id="office-state" data-testid="select-office-state">
                  <SelectValue placeholder="--" />
                </SelectTrigger>
                <SelectContent>
                  {US_STATES.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="office-zip">ZIP Code *</Label>
              <Input
                id="office-zip"
                placeholder="62701"
                value={zip}
                onChange={(e) => {
                  const v = e.target.value.replace(/[^\d-]/g, "");
                  if (v.length <= 10) setZip(v);
                }}
                required
                maxLength={10}
                data-testid="input-office-zip"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="office-phone">Phone Number *</Label>
            <Input
              id="office-phone"
              placeholder="(555) 123-4567"
              value={phone}
              onChange={(e) => setPhone(formatUSPhone(e.target.value))}
              required
              data-testid="input-office-phone"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="office-email">Office Email</Label>
            <Input
              id="office-email"
              type="email"
              placeholder="contact@eyecare.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              data-testid="input-office-email"
            />
          </div>

          <Button
            type="submit"
            disabled={createMutation.isPending || !isFormValid}
            data-testid="button-create-office"
          >
            {createMutation.isPending ? "Creating..." : "Create Office"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function AdminsSection({ officeId, admins, isOwner }: { officeId: string; admins: OfficeAdmin[]; isOwner: boolean }) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const { toast } = useToast();

  const addAdminMutation = useMutation({
    mutationFn: async () => {
      const res = await portalFetch(`/portal/api/offices/${officeId}/admins`, {
        method: "POST",
        body: JSON.stringify({ email: newAdminEmail.trim() }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to add admin");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Admin added" });
      setNewAdminEmail("");
      setShowAddForm(false);
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices", officeId] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const removeAdminMutation = useMutation({
    mutationFn: async (adminId: string) => {
      const res = await portalFetch(`/portal/api/offices/${officeId}/admins/${adminId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to remove admin");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Admin removed" });
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices", officeId] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  return (
    <div>
      <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
        <Users className="h-4 w-4" />
        Admins
      </h4>
      <div className="space-y-2 text-sm">
        {admins.map((admin) => (
          <div key={admin.id} className="flex items-center justify-between" data-testid={`admin-row-${admin.id}`}>
            <div className="flex items-center gap-2">
              <span>{admin.email}</span>
              <span className="text-xs bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded">{admin.role}</span>
            </div>
            {isOwner && admin.role !== "owner" && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-red-500 hover:text-red-700"
                onClick={() => {
                  if (confirm(`Remove ${admin.email} as admin?`)) {
                    removeAdminMutation.mutate(admin.id);
                  }
                }}
                disabled={removeAdminMutation.isPending}
                data-testid={`button-remove-admin-${admin.id}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        ))}
      </div>
      {isOwner && (
        <div className="mt-3">
          {showAddForm ? (
            <div className="flex items-center gap-2">
              <Input
                type="email"
                placeholder="admin@example.com"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                className="h-8 text-sm"
                data-testid="input-add-admin-email"
              />
              <Button
                size="sm"
                className="h-8"
                onClick={() => addAdminMutation.mutate()}
                disabled={!newAdminEmail.trim() || addAdminMutation.isPending}
                data-testid="button-add-admin-submit"
              >
                Add
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8"
                onClick={() => { setShowAddForm(false); setNewAdminEmail(""); }}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAddForm(true)}
              data-testid="button-add-admin"
            >
              <UserPlus className="h-3.5 w-3.5 mr-1" />
              Add Admin
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function OfficeCard({ officeId, onOpenDesktopFlow }: { officeId: string; onOpenDesktopFlow: (officeId: string) => void }) {
  const { toast } = useToast();

  const detailQuery = useQuery<OfficeDetail>({
    queryKey: ["/portal/api/offices", officeId],
    queryFn: async () => {
      const res = await portalFetch(`/portal/api/offices/${officeId}`);
      if (!res.ok) throw new Error("Failed to load office");
      return res.json();
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async () => {
      const res = await portalFetch(`/portal/api/offices/${officeId}/toggle-status`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to toggle status");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices", officeId] });
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices"] });
      toast({ title: "Office status updated" });
    },
  });

  const replaceHostMutation = useMutation({
    mutationFn: async () => {
      const res = await portalFetch(`/portal/api/offices/${officeId}/replace-host`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to replace host");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices", officeId] });
      toast({ title: "Host deactivated", description: "A new Host can now activate using the activation code." });
    },
  });

  const removeOfficeMutation = useMutation({
    mutationFn: async () => {
      const res = await portalFetch(`/portal/api/offices/${officeId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to remove office");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices"] });
      toast({ title: "Office removed" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const regenerateCodeMutation = useMutation({
    mutationFn: async () => {
      const res = await portalFetch(`/portal/api/offices/${officeId}/regenerate-code`, { method: "POST" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to regenerate code");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices", officeId] });
      toast({ title: "Activation code regenerated", description: "The old code will no longer work. Share the new code with the desktop app." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  if (detailQuery.isLoading) {
    return (
      <Card className="animate-pulse">
        <CardContent className="p-6">
          <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-1/3 mb-4" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-2/3" />
        </CardContent>
      </Card>
    );
  }

  if (!detailQuery.data) return null;

  const { office, activationCode, host, admins, currentAdminRole } = detailQuery.data;
  const isActive = office.status === "ACTIVE";
  const isOwner = currentAdminRole === "owner";

  function copyActivationCode() {
    if (activationCode) {
      navigator.clipboard.writeText(activationCode).then(() => {
        toast({ title: "Copied!", description: "Activation code copied to clipboard" });
      }).catch(() => {
        toast({ title: "Activation Code", description: activationCode });
      });
    }
  }

  function formatDate(dateStr: string | null) {
    if (!dateStr) return "Never";
    return new Date(dateStr).toLocaleString();
  }

  function getCheckinStatus(lastCheckinAt: string | null) {
    if (!lastCheckinAt) return { label: "Never checked in", color: "text-gray-500", icon: Clock };
    const lastCheckin = new Date(lastCheckinAt).getTime();
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    if (lastCheckin > sevenDaysAgo) {
      return { label: "Healthy", color: "text-green-600", icon: CheckCircle2 };
    }
    return { label: "Overdue", color: "text-red-600", icon: AlertTriangle };
  }

  return (
    <Card data-testid={`card-office-${officeId}`}>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            {office.name}
          </CardTitle>
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
              isActive ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
            }`}
            data-testid={`status-office-${officeId}`}
          >
            {office.status}
          </span>
        </div>
        <CardDescription>
          {office.address} &middot; {office.phone}
          {office.email && <> &middot; {office.email}</>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <h4 className="text-sm font-semibold mb-2">Activation Code</h4>
          {activationCode ? (
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-gray-100 dark:bg-gray-800 px-3 py-2 rounded text-sm font-mono break-all" data-testid={`text-activation-code-${officeId}`}>
                {activationCode}
              </code>
              <Button variant="outline" size="icon" onClick={copyActivationCode} data-testid={`button-copy-code-${officeId}`}>
                <Copy className="h-4 w-4" />
              </Button>
              {isOwner && (
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    if (confirm("Regenerate activation code? The current code will stop working.")) {
                      regenerateCodeMutation.mutate();
                    }
                  }}
                  disabled={regenerateCodeMutation.isPending}
                  data-testid={`button-regenerate-code-${officeId}`}
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              )}
            </div>
          ) : (
            <p className="text-sm text-gray-500">No activation code available</p>
          )}
          <p className="text-xs text-gray-500 mt-1">
            Enter this code in the Otto desktop app's Host setup screen to activate.
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
            <Monitor className="h-4 w-4" />
            Host Status
          </h4>
          {host ? (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Status</span>
                {(() => {
                  const status = getCheckinStatus(host.lastCheckinAt);
                  const Icon = status.icon;
                  return (
                    <span className={`flex items-center gap-1 ${status.color}`} data-testid={`text-host-status-${officeId}`}>
                      <Icon className="h-3.5 w-3.5" />
                      {status.label}
                    </span>
                  );
                })()}
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Installation ID</span>
                <span className="font-mono text-xs">{host.installationId.slice(0, 12)}...</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Fingerprint</span>
                <span className="font-mono text-xs">{host.hostFingerprint256.slice(0, 12)}...</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Activated</span>
                <span>{formatDate(host.activatedAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Last Check-in</span>
                <span data-testid={`text-last-checkin-${officeId}`}>{formatDate(host.lastCheckinAt)}</span>
              </div>
              {host.appVersion && (
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">App Version</span>
                  <span>{host.appVersion}</span>
                </div>
              )}
              {host.lastSeenIp && (
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Last Seen IP</span>
                  <span className="font-mono text-xs">{host.lastSeenIp}</span>
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => {
                  if (confirm("This will deactivate the current Host. The desktop app will need to re-activate with a new installation. Continue?")) {
                    replaceHostMutation.mutate();
                  }
                }}
                disabled={replaceHostMutation.isPending}
                data-testid={`button-replace-host-${officeId}`}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1" />
                {replaceHostMutation.isPending ? "Replacing..." : "Replace Host"}
              </Button>
            </div>
          ) : (
            <p className="text-sm text-gray-500 flex items-center gap-1" data-testid={`text-no-host-${officeId}`}>
              <XCircle className="h-4 w-4" />
              Not Activated — Enter the activation code in the desktop app to connect.
            </p>
          )}
        </div>

        <AdminsSection officeId={officeId} admins={admins || []} isOwner={isOwner} />

        <div className="pt-2 border-t flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenDesktopFlow(officeId)}
            data-testid={`button-open-desktop-flow-${officeId}`}
          >
            <Download className="h-3.5 w-3.5 mr-1" />
            Get Desktop & Setup Guides
          </Button>
          <Button
            variant={isActive ? "destructive" : "default"}
            size="sm"
            onClick={() => {
              const action = isActive ? "disable" : "enable";
              if (confirm(`Are you sure you want to ${action} this office? ${isActive ? "The desktop app will become read-only after the grace period." : ""}`)) {
                toggleMutation.mutate();
              }
            }}
            disabled={toggleMutation.isPending}
            data-testid={`button-toggle-office-${officeId}`}
          >
            <Power className="h-3.5 w-3.5 mr-1" />
            {toggleMutation.isPending ? "Updating..." : isActive ? "Disable Office" : "Enable Office"}
          </Button>
          {isOwner && (
            <Button
              variant="ghost"
              size="sm"
              className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950"
              onClick={() => {
                if (confirm(`Permanently remove "${office.name}"? This will delete the office, its activation code, host connection, and all admin access. This cannot be undone.`)) {
                  removeOfficeMutation.mutate();
                }
              }}
              disabled={removeOfficeMutation.isPending}
              data-testid={`button-remove-office-${officeId}`}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" />
              {removeOfficeMutation.isPending ? "Removing..." : "Remove Office"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function PortalDashboard() {
  const { user, logout } = usePortalAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const onboardingFromSignup = useMemo(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("onboarding") === "signup";
  }, []);
  const [showCreate, setShowCreate] = useState(onboardingFromSignup);

  const officesQuery = useQuery<PortalOffice[]>({
    queryKey: ["/portal/api/offices"],
    queryFn: async () => {
      const res = await portalFetch("/portal/api/offices");
      if (!res.ok) throw new Error("Failed to load offices");
      return res.json();
    },
  });

  const accessRequestsQuery = useQuery<PortalAccessRequest[]>({
    queryKey: ["/portal/api/auth/access-requests"],
    queryFn: async () => {
      const res = await portalFetch("/portal/api/auth/access-requests");
      if (res.status === 403) return [];
      if (!res.ok) throw new Error("Failed to load access requests");
      return res.json();
    },
    enabled: Boolean(user?.canApproveAccess),
    staleTime: 15_000,
    retry: false,
  });

  const approveAccessRequestMutation = useMutation({
    mutationFn: async (requestId: string) => {
      const res = await portalFetch(`/portal/api/auth/access-requests/${requestId}/approve`, {
        method: "POST",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to approve access request");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/portal/api/auth/access-requests"] });
      toast({ title: "Access approved" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  function openDesktopFlow(officeId?: string) {
    const officeQuery = officeId ? `?officeId=${encodeURIComponent(officeId)}` : "";
    setLocation(`/get-desktop${officeQuery}`);
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-800 border-b px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white" data-testid="portal-dashboard-title">Otto Portal</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">Office & License Management</p>
          </div>
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openDesktopFlow(officesQuery.data?.[0]?.id)}
              data-testid="button-header-get-desktop"
            >
              <Download className="h-4 w-4 mr-1" />
              Get Otto Desktop
            </Button>
            <span className="text-sm text-gray-600 dark:text-gray-400" data-testid="text-user-email">{user?.email}</span>
            <Button variant="ghost" size="sm" onClick={logout} data-testid="button-logout">
              <LogOut className="h-4 w-4 mr-1" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <div className="bg-indigo-50 dark:bg-indigo-950 border-b border-indigo-100 dark:border-indigo-900 px-6 py-3" data-testid="trust-banner">
        <div className="max-w-4xl mx-auto flex items-center gap-2 text-sm text-indigo-700 dark:text-indigo-300">
          <Shield className="h-4 w-4 flex-shrink-0" />
          <span>You're managing licenses and billing. Patient data is never stored here.</span>
        </div>
      </div>

      <main className="max-w-4xl mx-auto p-6 space-y-6">
        {user?.canApproveAccess && (
          <Card className="border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/30" data-testid="card-access-requests">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserCheck className="h-4 w-4" />
                Pending Portal Access Requests
              </CardTitle>
              <CardDescription>
                Review and approve new portal accounts before first sign-in.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {accessRequestsQuery.isLoading ? (
                <p className="text-sm text-gray-500">Loading requests...</p>
              ) : (accessRequestsQuery.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-gray-600 dark:text-gray-400">No pending requests.</p>
              ) : (
                <div className="space-y-2">
                  {accessRequestsQuery.data?.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-md border border-amber-200 dark:border-amber-900 px-3 py-2"
                      data-testid={`row-access-request-${request.id}`}
                    >
                      <div>
                        <p className="text-sm font-medium">{request.email}</p>
                        <p className="text-xs text-gray-500">
                          Requested {new Date(request.requestedAt).toLocaleString()}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => approveAccessRequestMutation.mutate(request.id)}
                        disabled={approveAccessRequestMutation.isPending}
                        data-testid={`button-approve-access-${request.id}`}
                      >
                        Approve
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {(onboardingFromSignup || (officesQuery.data?.length ?? 0) > 0) && (
          <Card className="border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30" data-testid="card-desktop-onboarding">
            <CardContent className="py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="font-semibold text-gray-900 dark:text-gray-100">Next step: install and activate Otto Desktop</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Download your installer package with activation code, then use the two setup/recovery guide pages.
                </p>
              </div>
              <Button
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => openDesktopFlow(officesQuery.data?.length === 1 ? officesQuery.data[0].id : undefined)}
                data-testid="button-open-desktop-flow"
              >
                Open Get Otto Desktop
              </Button>
            </CardContent>
          </Card>
        )}

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Your Offices</h2>
          <Button onClick={() => setShowCreate(!showCreate)} data-testid="button-show-create-office">
            <Plus className="h-4 w-4 mr-1" />
            {showCreate ? "Cancel" : "New Office"}
          </Button>
        </div>

        {showCreate && (
          <CreateOfficeForm
            onCreated={(officeId) => {
              setShowCreate(false);
              queryClient.invalidateQueries({ queryKey: ["/portal/api/offices"] });
              openDesktopFlow(officeId);
            }}
          />
        )}

        {officesQuery.isLoading && (
          <div className="text-center py-8 text-gray-500">Loading offices...</div>
        )}

        {officesQuery.data && officesQuery.data.length === 0 && !showCreate && (
          <Card>
            <CardContent className="text-center py-12">
              <Building2 className="h-12 w-12 mx-auto text-gray-400 mb-4" />
              <p className="text-gray-600 dark:text-gray-400 mb-4">No offices yet. Create one to get started.</p>
              <Button onClick={() => setShowCreate(true)} data-testid="button-create-first-office">
                <Plus className="h-4 w-4 mr-1" />
                Create Your First Office
              </Button>
            </CardContent>
          </Card>
        )}

        {officesQuery.data?.map((office) => (
          <OfficeCard key={office.id} officeId={office.id} onOpenDesktopFlow={openDesktopFlow} />
        ))}
      </main>
    </div>
  );
}
