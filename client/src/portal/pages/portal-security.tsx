import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { usePortalAuth } from "../hooks/use-portal-auth";
import { getCsrfHeader } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { ShieldCheck, ShieldAlert, Copy, Download } from "lucide-react";
import PortalHeader from "../components/portal-header";

type Enrollment = { secret: string; otpauthUrl: string };

async function mfaPost(path: string, body?: unknown) {
  const res = await fetch(`/portal/api/mfa/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...getCsrfHeader(document.cookie) },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

/**
 * Two-factor setup for portal users (A6, 164.312(d)). Mandatory for
 * super_admins — they are 403'd from privileged routes until enrolled.
 */
export default function PortalSecurity() {
  const { user } = usePortalAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const enabled = !!user?.mfaEnabled;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  const startEnroll = () =>
    run(async () => {
      setEnrollment(await mfaPost("enroll"));
      setCode("");
    });

  const verifyEnroll = () =>
    run(async () => {
      const data = await mfaPost("verify-enroll", { token: code.trim() });
      setRecoveryCodes(data.recoveryCodes);
      setEnrollment(null);
      setCode("");
      await queryClient.invalidateQueries({ queryKey: ["/portal/api/auth/session"] });
    });

  const disable = () =>
    run(async () => {
      await mfaPost("disable", { token: code.trim() });
      setCode("");
      await queryClient.invalidateQueries({ queryKey: ["/portal/api/auth/session"] });
      toast({ title: "Two-factor authentication disabled" });
    });

  function copyCodes(codes: string[]) {
    navigator.clipboard.writeText(codes.join("\n"));
    toast({ title: "Recovery codes copied" });
  }

  function downloadCodes(codes: string[]) {
    const url = URL.createObjectURL(new Blob([codes.join("\n") + "\n"], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "otto-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <PortalHeader />

      <div className="max-w-2xl mx-auto px-4 py-12 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white" data-testid="portal-security-title">
            Security
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Two-factor authentication for {user?.email}.
          </p>
        </div>

        {/* Recovery codes are returned once, at enrollment. */}
        {recoveryCodes && (
          <Card className="border-amber-300 dark:border-amber-700" data-testid="card-recovery-codes">
            <CardHeader>
              <CardTitle className="text-lg">Save your recovery codes</CardTitle>
              <CardDescription>
                Each code works once if you lose your authenticator. They will not be shown again.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2 font-mono text-sm bg-gray-50 dark:bg-gray-800 rounded-md p-4">
                {recoveryCodes.map((c) => (
                  <span key={c} data-testid="text-recovery-code">{c}</span>
                ))}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => copyCodes(recoveryCodes)} data-testid="button-copy-recovery-codes">
                  <Copy className="h-4 w-4 mr-2" /> Copy
                </Button>
                <Button variant="outline" size="sm" onClick={() => downloadCodes(recoveryCodes)} data-testid="button-download-recovery-codes">
                  <Download className="h-4 w-4 mr-2" /> Download
                </Button>
                <Button size="sm" className="ml-auto" onClick={() => setRecoveryCodes(null)} data-testid="button-recovery-codes-done">
                  I've saved them
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Card data-testid="card-mfa">
          <CardHeader>
            <div className="flex items-center gap-2">
              {enabled ? (
                <ShieldCheck className="h-5 w-5 text-green-600 dark:text-green-400" />
              ) : (
                <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              )}
              <CardTitle className="text-lg" data-testid="text-mfa-status">
                {enabled ? "Two-factor authentication is on" : "Two-factor authentication is off"}
              </CardTitle>
            </div>
            <CardDescription>
              {enabled
                ? "You'll be asked for a code from your authenticator app each time you sign in."
                : "Protect your account with a code from an authenticator app (Google Authenticator, 1Password, Authy)."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {enabled ? (
              <div className="space-y-3">
                <Label htmlFor="mfa-disable-code">Enter a current code to turn it off</Label>
                <Input
                  id="mfa-disable-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  data-testid="input-mfa-disable-code"
                />
                <Button variant="destructive" onClick={disable} disabled={busy || !code.trim()} data-testid="button-mfa-disable">
                  {busy ? "Working…" : "Turn off two-factor"}
                </Button>
              </div>
            ) : enrollment ? (
              <div className="space-y-4">
                <div className="flex justify-center bg-white rounded-md p-4 border border-gray-200">
                  <QRCodeSVG value={enrollment.otpauthUrl} size={180} data-testid="qr-mfa-enroll" />
                </div>
                <div className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
                  <p>Scan the code, or enter this key manually:</p>
                  <code
                    className="block break-all font-mono text-xs bg-gray-50 dark:bg-gray-800 rounded p-2"
                    data-testid="text-mfa-secret"
                  >
                    {enrollment.secret}
                  </code>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mfa-verify-code">Then enter the 6-digit code it shows</Label>
                  <Input
                    id="mfa-verify-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="123456"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    data-testid="input-mfa-verify-code"
                  />
                </div>
                <div className="flex gap-2">
                  <Button onClick={verifyEnroll} disabled={busy || !code.trim()} data-testid="button-mfa-verify-enroll">
                    {busy ? "Verifying…" : "Verify & enable"}
                  </Button>
                  <Button variant="ghost" onClick={() => setEnrollment(null)} disabled={busy} data-testid="button-mfa-cancel-enroll">
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button onClick={startEnroll} disabled={busy} data-testid="button-mfa-start-enroll">
                {busy ? "Working…" : "Set up two-factor authentication"}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
