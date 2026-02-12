import { useState, useEffect } from "react";
import { usePortalAuth } from "../hooks/use-portal-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { Building2, Key, CreditCard, Shield } from "lucide-react";
import PortalHeader from "../components/portal-header";

export default function PortalAuth({ mode }: { mode: "login" | "signup" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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
        setPostAuthDestination("/dashboard?onboarding=signup");
        await signup(email, password);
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
                  {mode === "login" ? "Sign In to Otto" : "Create Your Otto Account"}
                </CardTitle>
              </div>
              <CardDescription className="text-gray-600 dark:text-gray-400">
                {mode === "login"
                  ? "Sign in to manage your offices, licenses, and subscriptions."
                  : "Get started with office management, licensing, and billing."}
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
                  {loading ? "Loading..." : mode === "login" ? "Sign In" : "Sign Up"}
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
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              {mode === "login"
                ? "Sign in to manage your offices, licenses, and subscriptions. Otto is your control plane — your patient data stays local."
                : "Create your Otto account to manage licensing and billing for your practice. No patient data is ever stored or transmitted through Otto."}
            </p>
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-3">
              What you'll be able to do:
            </p>
            <ul className="space-y-2">
              <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Building2 className="h-4 w-4 text-indigo-500 flex-shrink-0" />
                Manage offices and their desktop installations
              </li>
              <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Key className="h-4 w-4 text-indigo-500 flex-shrink-0" />
                Generate and manage activation codes
              </li>
              <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <CreditCard className="h-4 w-4 text-indigo-500 flex-shrink-0" />
                Handle subscriptions and billing
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
