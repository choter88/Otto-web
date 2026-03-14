import { useState, useEffect } from "react";
import { usePortalAuth } from "../hooks/use-portal-auth";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { CheckCircle2, Shield } from "lucide-react";
import PortalHeader from "../components/portal-header";

export default function PortalAuth({ mode }: { mode: "login" | "signup" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [practiceName, setPracticeName] = useState("");
  const [postAuthDestination, setPostAuthDestination] = useState("/dashboard");
  const [loading, setLoading] = useState(false);
  const { login, user } = usePortalAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (user) {
      setLocation(postAuthDestination);
    }
  }, [user, postAuthDestination, setLocation]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (mode === "signup" && password !== confirmPassword) {
      toast({ title: "Error", description: "Passwords do not match", variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        setPostAuthDestination("/dashboard");
        await login(email, password);
      } else {
        const res = await fetch("/portal/api/auth/signup-and-checkout", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, practiceName }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Signup failed");

        // Session is set server-side; invalidate so auth context picks up the user
        await queryClient.invalidateQueries({ queryKey: ["/portal/api/auth/session"] });

        if (data.checkoutUrl) {
          window.location.href = data.checkoutUrl;
        } else {
          setPostAuthDestination(`/get-desktop?officeId=${data.officeId}`);
        }
      }
    } catch (error: any) {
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
                  {mode === "login" ? "Portal Sign In" : "Get Started with Otto"}
                </CardTitle>
              </div>
              <CardDescription className="text-gray-600 dark:text-gray-400">
                {mode === "login"
                  ? "Sign in to manage your practice."
                  : "Start your 14-day free trial. No credit card required."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "signup" && (
                  <div>
                    <Input
                      type="text"
                      placeholder="Practice Name"
                      value={practiceName}
                      onChange={(e) => setPracticeName(e.target.value)}
                      required
                      className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                      data-testid="input-practice-name"
                    />
                  </div>
                )}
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
                  {loading ? "Loading..." : mode === "login" ? "Sign In" : "Start Free Trial"}
                </Button>
              </form>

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
