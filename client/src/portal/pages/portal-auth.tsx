import { useState, useEffect } from "react";
import { usePortalAuth } from "../hooks/use-portal-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { CheckCircle2, Clock3, Shield } from "lucide-react";
import PortalHeader from "../components/portal-header";

export default function PortalAuth({ mode }: { mode: "login" | "signup" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pendingApprovalEmail, setPendingApprovalEmail] = useState<string | null>(null);
  const [postAuthDestination, setPostAuthDestination] = useState("/dashboard");
  const [loading, setLoading] = useState(false);
  const { login, signup, user } = usePortalAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (user) {
      setLocation(postAuthDestination);
    }
  }, [user, postAuthDestination, setLocation]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPendingApprovalEmail(null);

    if (mode === "signup" && password !== confirmPassword) {
      toast({ title: "Error", description: "Passwords do not match", variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        setPostAuthDestination("/dashboard");
        const result = await login(email, password);
        if (result.pendingApproval) {
          setPendingApprovalEmail(email.trim());
        }
      } else {
        setPostAuthDestination("/dashboard?onboarding=signup");
        const result = await signup(email, password);
        if (result.pendingApproval) {
          setPendingApprovalEmail(email.trim());
          setPassword("");
          setConfirmPassword("");
          toast({
            title: "Request submitted",
            description: "Your account is pending manual approval. You can sign in after approval.",
          });
        }
      }
    } catch (error: any) {
      if (error?.code === "PENDING_APPROVAL") {
        setPendingApprovalEmail(email.trim());
        return;
      }

      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <PortalHeader />

      <div className="flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md space-y-6">
          <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
            <CardHeader className="text-center">
              <div className="flex items-center justify-center gap-2 mb-2">
                <Shield className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                <CardTitle className="text-2xl font-bold text-gray-900 dark:text-white" data-testid="portal-auth-title">
                  {mode === "login" ? "Portal Sign In" : "Request Portal Access"}
                </CardTitle>
              </div>
              <CardDescription className="text-gray-600 dark:text-gray-400">
                {mode === "login"
                  ? "Manage offices, activation codes, and desktop downloads."
                  : "Create your request. Access is manually approved before first sign-in."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Input
                    type="email"
                    placeholder="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                    data-testid="input-email"
                  />
                </div>
                <div>
                  <Input
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                    data-testid="input-password"
                  />
                </div>
                {mode === "signup" && (
                  <div>
                    <Input
                      type="password"
                      placeholder="Confirm Password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={8}
                      className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                      data-testid="input-confirm-password"
                    />
                  </div>
                )}
                <Button
                  type="submit"
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white"
                  disabled={loading}
                  data-testid="button-submit"
                >
                  {loading ? "Loading..." : mode === "login" ? "Sign In" : "Submit Request"}
                </Button>
              </form>

              {mode === "signup" && (
                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                  New portal accounts require manual approval.
                </p>
              )}

              <div className="mt-4 text-center text-sm">
                {mode === "login" ? (
                  <p className="text-gray-600 dark:text-gray-400">
                    Don't have an account?{" "}
                    <button
                      onClick={() => setLocation("/signup")}
                      className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                      data-testid="link-signup"
                    >
                      Sign up
                    </button>
                  </p>
                ) : (
                  <p className="text-gray-600 dark:text-gray-400">
                    Already have an account?{" "}
                    <button
                      onClick={() => setLocation("/login")}
                      className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                      data-testid="link-login"
                    >
                      Sign in
                    </button>
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {pendingApprovalEmail && (
            <Card className="bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-900" data-testid="card-pending-approval">
              <CardContent className="py-4">
                <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200">
                  <Clock3 className="h-4 w-4 mt-0.5 shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold">Access pending approval</p>
                    <p className="mt-1">
                      {pendingApprovalEmail} is waiting for manual review. You can sign in after approval.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-5" data-testid="section-trust-copy">
            <p className="text-sm text-gray-700 dark:text-gray-300">
              Otto Portal handles licensing and billing only.
            </p>
            <p className="text-sm text-gray-700 dark:text-gray-300 mt-2">
              Patient data is stored locally in your office systems. Otto does not store PHI in the cloud.
            </p>
            <div className="mt-3 flex items-center gap-2 text-xs text-green-700 dark:text-green-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Local data storage only
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
