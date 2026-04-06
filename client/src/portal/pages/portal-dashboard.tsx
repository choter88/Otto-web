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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Copy, CreditCard, Download, LogOut, Plus, Building2, Power, Monitor, Clock, CheckCircle2, AlertTriangle, UserPlus, Trash2, Users, Shield, History, ChevronDown, ChevronUp } from "lucide-react";
import { BillingBanner } from "./portal-billing";

type PortalOffice = {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string | null;
  status: string;
  hostReplacementPending: boolean;
  hostReplacementStartedAt: string | null;
  subscriptionStatus: string | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  clientSlots: number;
  tabletSlots: number;
  pricingPhase: string | null;
  monthlyPriceCents: number | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  // @deprecated — kept for backward compat
  pricingTier: string | null;
  tabletAddonEnabled: boolean | null;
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
  admins: OfficeAdmin[];
  currentAdminRole: string;
};

type ClaimIssueResponse = {
  officeId: string;
  claimCode: string;
  tokenLast4: string;
  expiresAt: string;
  singleUse: boolean;
  warning?: string;
};

type ActivationAuditEvent = {
  id: string;
  eventType: "claim_code_created" | "claim_code_verified" | "claim_code_consumed" | "claim_code_expired" | "host_replaced_started" | "host_replaced_completed";
  metadata: Record<string, any>;
  createdAt: string;
  actorEmail: string | null;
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

function formatDate(dateStr: string | null) {
  if (!dateStr) return "Never";
  return new Date(dateStr).toLocaleString();
}

function eventLabel(eventType: ActivationAuditEvent["eventType"]): string {
  switch (eventType) {
    case "claim_code_created":
      return "Claim code created";
    case "claim_code_verified":
      return "Claim code verified";
    case "claim_code_consumed":
      return "Claim code consumed";
    case "claim_code_expired":
      return "Claim code expired";
    case "host_replaced_started":
      return "Replace Host started";
    case "host_replaced_completed":
      return "Replace Host completed";
    default:
      return eventType;
  }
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
        <CardDescription>Add a new practice location</CardDescription>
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

const MAX_SEATS = 30;

type SeatAction = { action: "add" | "remove"; type: "client" | "tablet" } | null;

function PlanPricingSection({ office, officeId }: { office: PortalOffice; officeId: string }) {
  const { toast } = useToast();
  const [pendingSeatAction, setPendingSeatAction] = useState<SeatAction>(null);
  const clientSlots = office.clientSlots ?? 1;
  const tabletSlots = office.tabletSlots ?? 0;
  const pricingPhase = office.pricingPhase ?? "standard";
  const monthlyPrice = ((office.monthlyPriceCents ?? 4000) / 100).toFixed(2);
  const hasSubscription = office.stripeSubscriptionId && ["active", "trialing"].includes(office.subscriptionStatus ?? "");
  const isTrialing = !office.stripeSubscriptionId && office.trialEndsAt;

  const trialDaysRemaining = (() => {
    if (!office.trialEndsAt) return null;
    const diff = new Date(office.trialEndsAt).getTime() - Date.now();
    if (diff <= 0) return 0;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  })();

  const trialExpired = trialDaysRemaining !== null && trialDaysRemaining <= 0 && !hasSubscription;

  const seatMutation = useMutation({
    mutationFn: async ({ action, type }: { action: "add" | "remove"; type: "client" | "tablet" }) => {
      const res = await portalFetch(`/portal/api/offices/${officeId}/seats/${action}`, {
        method: "POST",
        body: JSON.stringify({ type, quantity: 1 }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || `Failed to ${action} ${type}`);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices", officeId] });
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const phaseBadge = pricingPhase === "founding" ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
      Founding Member — 30% off for life
    </span>
  ) : pricingPhase === "early" ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
      Early Adopter — 15% off for life
    </span>
  ) : null;

  return (
    <div>
      <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
        Plan &amp; Pricing
        {phaseBadge}
      </h4>

      {/* Trial banner */}
      {isTrialing && trialDaysRemaining !== null && trialDaysRemaining > 0 && (
        <div className={`rounded-md px-3 py-2 mb-3 text-sm ${
          trialDaysRemaining <= 2
            ? "bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800"
            : "bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800"
        }`}>
          Free trial: {trialDaysRemaining} day{trialDaysRemaining !== 1 ? "s" : ""} remaining.
          After trial: ${monthlyPrice}/mo
        </div>
      )}

      {trialExpired && (
        <div className="rounded-md px-3 py-2 mb-3 text-sm bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800">
          Your trial has ended. Subscribe now to continue using Otto.
        </div>
      )}

      <div className="space-y-3 text-sm">
        {/* Workstations control */}
        <div className="flex items-center justify-between">
          <span className="text-gray-600 dark:text-gray-400">Client Workstations</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={clientSlots <= 1 || seatMutation.isPending}
              onClick={() => setPendingSeatAction({ action: "remove", type: "client" })}
            >
              -
            </Button>
            <span className="w-6 text-center font-medium">{clientSlots}</span>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={clientSlots >= MAX_SEATS || seatMutation.isPending}
              title={clientSlots >= MAX_SEATS ? `Capped at ${MAX_SEATS} to protect against accidental charges. Contact support for more.` : undefined}
              onClick={() => setPendingSeatAction({ action: "add", type: "client" })}
            >
              +
            </Button>
          </div>
        </div>

        {/* Tablets control */}
        <div className="flex items-center justify-between">
          <span className="text-gray-600 dark:text-gray-400">Lab Board Tablets</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={tabletSlots <= 0 || seatMutation.isPending}
              onClick={() => setPendingSeatAction({ action: "remove", type: "tablet" })}
            >
              -
            </Button>
            <span className="w-6 text-center font-medium">{tabletSlots}</span>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={tabletSlots >= MAX_SEATS || seatMutation.isPending}
              title={tabletSlots >= MAX_SEATS ? `Capped at ${MAX_SEATS} to protect against accidental charges. Contact support for more.` : undefined}
              onClick={() => setPendingSeatAction({ action: "add", type: "tablet" })}
            >
              +
            </Button>
          </div>
        </div>

        {/* Seat change confirmation dialog */}
        <AlertDialog open={!!pendingSeatAction} onOpenChange={(open) => { if (!open) setPendingSeatAction(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {pendingSeatAction?.action === "add" ? "Add" : "Remove"} {pendingSeatAction?.type === "client" ? "workstation" : "tablet"}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                {pendingSeatAction?.action === "add"
                  ? "Your monthly price will increase."
                  : "Your monthly price will decrease."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => {
                if (pendingSeatAction) {
                  seatMutation.mutate(pendingSeatAction);
                }
                setPendingSeatAction(null);
              }}>
                Confirm
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Monthly total */}
        <div className="flex justify-between pt-1 border-t border-gray-200 dark:border-gray-700">
          <span className="text-gray-600 dark:text-gray-400">Monthly total</span>
          <span className="font-semibold">${monthlyPrice}/mo</span>
        </div>

        {/* Configuration summary */}
        <div className="text-xs text-gray-500 dark:text-gray-400">
          Host + {clientSlots} Client{clientSlots !== 1 ? "s" : ""}{tabletSlots > 0 ? ` + ${tabletSlots} Tablet${tabletSlots !== 1 ? "s" : ""}` : ""}
        </div>
      </div>
    </div>
  );
}

function OfficeCard({ officeId, onOpenDesktopFlow }: { officeId: string; onOpenDesktopFlow: () => void }) {
  const { toast } = useToast();
  const [isClaimDialogOpen, setIsClaimDialogOpen] = useState(false);
  const [claimDialogMode, setClaimDialogMode] = useState<"host_setup" | "host_replace">("host_setup");
  const [freshClaim, setFreshClaim] = useState<ClaimIssueResponse | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const detailQuery = useQuery<OfficeDetail>({
    queryKey: ["/portal/api/offices", officeId],
    queryFn: async () => {
      const res = await portalFetch(`/portal/api/offices/${officeId}`);
      if (!res.ok) throw new Error("Failed to load office");
      return res.json();
    },
  });

  const activationHistoryQuery = useQuery<ActivationAuditEvent[]>({
    queryKey: ["/portal/api/desktop/history", officeId],
    queryFn: async () => {
      const res = await portalFetch(`/portal/api/desktop/history/${officeId}`);
      if (!res.ok) throw new Error("Failed to load activation history");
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

  const generateClaimMutation = useMutation({
    mutationFn: async () => {
      const res = await portalFetch("/portal/api/desktop/claims", {
        method: "POST",
        body: JSON.stringify({ officeId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate claim code");
      }
      return data as ClaimIssueResponse;
    },
    onSuccess: (data) => {
      setClaimDialogMode("host_setup");
      setFreshClaim(data);
      setIsClaimDialogOpen(true);
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices", officeId] });
      queryClient.invalidateQueries({ queryKey: ["/portal/api/desktop/history", officeId] });
      toast({ title: "Claim code generated" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const replaceHostMutation = useMutation({
    mutationFn: async () => {
      const res = await portalFetch("/portal/api/desktop/host-replace", {
        method: "POST",
        body: JSON.stringify({ officeId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create recovery claim code");
      }
      return data as ClaimIssueResponse;
    },
    onSuccess: (data) => {
      setClaimDialogMode("host_replace");
      setFreshClaim(data);
      setIsClaimDialogOpen(true);
      queryClient.invalidateQueries({ queryKey: ["/portal/api/offices", officeId] });
      queryClient.invalidateQueries({ queryKey: ["/portal/api/desktop/history", officeId] });
      toast({ title: "Recovery claim code generated", description: "Use this single-use code on the replacement Host computer." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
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

  const { office, latestClaim, host, admins, currentAdminRole } = detailQuery.data;
  const isActive = office.status === "ACTIVE";
  const isOwner = currentAdminRole === "owner";

  async function copyClaimCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast({ title: "Copied", description: "Claim code copied to clipboard." });
    } catch {
      toast({ title: "Copy failed", description: "Please copy the code manually.", variant: "destructive" });
    }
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

  const claimCodeToShow = freshClaim?.claimCode ?? null;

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
        {(office.address || office.phone || office.email) && (
          <CardDescription>
            {[office.address, office.phone, office.email].filter(Boolean).join(" · ")}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {/* ---------- Un-activated office: simplified view ---------- */}
        {!host ? (
          <>
            <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20 p-4">
              <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                <Download className="h-4 w-4" />
                Download &amp; install Otto Desktop
              </h4>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                Download Otto Desktop and run the installer on the computer that will be your office Host.
              </p>
              <Button
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => onOpenDesktopFlow()}
                data-testid={`button-setup-host-${officeId}`}
              >
                <Download className="h-4 w-4 mr-1" />
                Download &amp; Install
              </Button>
            </div>

            {/* Collapsible advanced section for un-activated offices */}
            <button
              type="button"
              className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
              onClick={() => setShowAdvanced(!showAdvanced)}
            >
              {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showAdvanced ? "Hide" : "Show"} admin settings
            </button>

            {showAdvanced && (
              <>
                <AdminsSection officeId={officeId} admins={admins || []} isOwner={isOwner} />
                <div className="pt-2 border-t flex items-center gap-2">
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
                        if (confirm(`Permanently remove "${office.name}"? This will delete the office, host claims, host connection, and all admin access. This cannot be undone.`)) {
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
              </>
            )}
          </>
        ) : (
          /* ---------- Activated office: full view ---------- */
          <>
            <div>
              <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                <Monitor className="h-4 w-4" />
                Host computer status
              </h4>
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
              </div>
            </div>

            {/* Plan & Pricing */}
            <PlanPricingSection office={office} officeId={officeId} />

            <div>
              <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                <History className="h-4 w-4" />
                Activation history
              </h4>
              {activationHistoryQuery.isLoading ? (
                <p className="text-sm text-gray-500">Loading history...</p>
              ) : (activationHistoryQuery.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-gray-500">No activation events yet.</p>
              ) : (
                <div className="max-h-40 overflow-auto rounded border border-gray-200 dark:border-gray-800 divide-y divide-gray-200 dark:divide-gray-800">
                  {activationHistoryQuery.data?.map((event) => (
                    <div key={event.id} className="px-3 py-2 text-xs text-gray-600 dark:text-gray-300" data-testid={`event-${event.id}`}>
                      <div className="font-medium">{eventLabel(event.eventType)}</div>
                      <div>{formatDate(event.createdAt)}{event.actorEmail ? ` • ${event.actorEmail}` : ""}</div>
                      {event.metadata?.tokenLast4 && <div>Code: ••••{String(event.metadata.tokenLast4)}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-sm font-semibold mb-2">Office admin settings</h4>
              <div className="flex flex-wrap gap-2">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      data-testid={`button-replace-host-${officeId}`}
                    >
                      Replace Host computer
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Replace Host computer?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This deactivates the current Host computer. After replacing, sign in to Otto Desktop on the new machine with your portal account to reactivate.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => replaceHostMutation.mutate()}
                        disabled={replaceHostMutation.isPending}
                        data-testid={`button-confirm-replace-host-${officeId}`}
                      >
                        {replaceHostMutation.isPending ? "Replacing..." : "Replace Host"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
              {office.hostReplacementPending && (
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-2">
                  Host replacement is in progress. Sign in to Otto Desktop on the new machine to complete setup.
                </p>
              )}
            </div>

            <AdminsSection officeId={officeId} admins={admins || []} isOwner={isOwner} />

            <div className="pt-2 border-t flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenDesktopFlow()}
                data-testid={`button-open-desktop-flow-${officeId}`}
              >
                <Download className="h-3.5 w-3.5 mr-1" />
                Get Otto Desktop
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
                    if (confirm(`Permanently remove "${office.name}"? This will delete the office, host claims, host connection, and all admin access. This cannot be undone.`)) {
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
          </>
        )}
      </CardContent>

      <Dialog open={isClaimDialogOpen} onOpenChange={setIsClaimDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{claimDialogMode === "host_replace" ? "Recovery Claim Code" : "Host Claim Code"}</DialogTitle>
            <DialogDescription>
              This code is single-use and expires in 24 hours. For security, it cannot be viewed again after closing.
            </DialogDescription>
          </DialogHeader>
          {claimCodeToShow && (
            <div className="space-y-3">
              <code className="w-full block rounded bg-gray-100 dark:bg-gray-800 px-3 py-2 text-center text-base font-mono tracking-wide" data-testid={`text-claim-code-${officeId}`}>
                {claimCodeToShow}
              </code>
              <p className="text-xs text-gray-500">
                Expires: {freshClaim ? formatDate(freshClaim.expiresAt) : "24 hours"}
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Warning: Claim codes are single-use. Regenerating will revoke the previous code.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                if (claimCodeToShow) {
                  copyClaimCode(claimCodeToShow);
                }
              }}
              disabled={!claimCodeToShow}
              data-testid={`button-copy-claim-${officeId}`}
            >
              <Copy className="h-4 w-4 mr-1" />
              Copy
            </Button>
            <Button
              onClick={() => {
                if (claimDialogMode === "host_replace") {
                  replaceHostMutation.mutate();
                  return;
                }
                generateClaimMutation.mutate();
              }}
              disabled={generateClaimMutation.isPending || replaceHostMutation.isPending}
              data-testid={`button-regenerate-claim-${officeId}`}
            >
              Regenerate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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

  function openDesktopFlow() {
    setLocation("/get-desktop");
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-800 border-b px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white" data-testid="portal-dashboard-title">Otto Portal</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">Manage your practice</p>
          </div>
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openDesktopFlow()}
              data-testid="button-header-get-desktop"
            >
              <Download className="h-4 w-4 mr-1" />
              Get Otto Desktop
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLocation("/billing")}
              data-testid="button-header-billing"
            >
              <CreditCard className="h-4 w-4 mr-1" />
              Billing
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
          <span>You're managing office licenses. Patient data is never stored here.</span>
        </div>
      </div>

      <main className="max-w-4xl mx-auto p-6 space-y-6">
        <BillingBanner offices={officesQuery.data ?? []} />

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
              openDesktopFlow();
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
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">No offices yet</h3>
              <p className="text-gray-600 dark:text-gray-400 mb-1">Create an office to get started with Otto Desktop.</p>
              <p className="text-sm text-gray-500 dark:text-gray-500 mb-6">Each office gets one Host computer that runs the Otto Desktop app.</p>
              <Button onClick={() => setShowCreate(true)} data-testid="button-create-first-office">
                <Plus className="h-4 w-4 mr-1" />
                Create Office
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
