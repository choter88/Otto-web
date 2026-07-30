import { useState, useEffect } from "react";
import { usePortalAuth } from "../hooks/use-portal-auth";
import { useQueryClient } from "@tanstack/react-query";
import { getCsrfHeader } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useLocation, Link } from "wouter";
import { Shield } from "lucide-react";
import PortalHeader from "../components/portal-header";
import { mfaChallengeBody } from "../lib/mfa-code";

const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA",
  "HI","ID","IL","IN","IA","KS","KY","LA","ME","MD",
  "MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC",
  "SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC",
];

function formatUSPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 0) return "";
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
}

function autoCapitalize(value: string): string {
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function PortalAuth({ mode }: { mode: "login" | "signup" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [practiceName, setPracticeName] = useState("");
  const [street, setStreet] = useState("");
  const [suite, setSuite] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [phone, setPhone] = useState("");
  const [postAuthDestination, setPostAuthDestination] = useState("/dashboard");
  const [loading, setLoading] = useState(false);
  // Second-factor step: the password checked out but no session exists yet (A6).
  const [mfaChallenge, setMfaChallenge] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const { login, user } = usePortalAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (user) {
      setLocation(postAuthDestination);
    }
  }, [user, postAuthDestination, setLocation]);

  function buildAddress(): string {
    let addr = street.trim();
    if (suite.trim()) addr += `, ${suite.trim()}`;
    addr += `, ${city.trim()}, ${state} ${zip.trim()}`;
    return addr;
  }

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
        const result = await login(
          email,
          password,
          mfaChallenge ? mfaChallengeBody(mfaCode) : undefined,
        );
        // No session yet — collect the code and re-submit the same credentials.
        if (result?.mfaRequired) {
          setMfaChallenge(true);
          setMfaCode("");
          return;
        }
      } else {
        const res = await fetch("/portal/api/auth/signup-and-checkout", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", ...getCsrfHeader(document.cookie) },
          body: JSON.stringify({
            email,
            password,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            practiceName,
            address: buildAddress(),
            phone: phone.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Signup failed");

        // Session is set server-side; invalidate so auth context picks up the user
        await queryClient.invalidateQueries({ queryKey: ["/portal/api/auth/session"] });

        // No payment at signup — user gets a 7-day trial starting at host activation.
        setPostAuthDestination("/get-desktop");
      }
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  const signupFormValid = mode !== "signup" || (
    firstName.trim().length >= 1 &&
    lastName.trim().length >= 1 &&
    practiceName.trim().length >= 2 &&
    street.trim().length >= 3 &&
    city.trim().length >= 2 &&
    state.length === 2 &&
    /^\d{5}(-\d{4})?$/.test(zip.trim()) &&
    phone.replace(/\D/g, "").length === 10
  );

  if (mfaChallenge) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <PortalHeader />
        <div className="flex items-center justify-center px-4 py-16">
          <Card className="w-full max-w-md bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
            <CardHeader className="text-center">
              <div className="flex items-center justify-center gap-2 mb-2">
                <Shield className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                <CardTitle className="text-2xl font-bold text-gray-900 dark:text-white" data-testid="portal-mfa-title">
                  Two-Factor Verification
                </CardTitle>
              </div>
              <CardDescription className="text-gray-600 dark:text-gray-400">
                Enter the 6-digit code from your authenticator app, or one of your recovery codes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  required
                  className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 text-center tracking-widest"
                  data-testid="input-mfa-code"
                />
                <Button
                  type="submit"
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white"
                  disabled={loading || !mfaCode.trim()}
                  data-testid="button-mfa-verify"
                >
                  {loading ? "Verifying..." : "Verify"}
                </Button>
              </form>
              <div className="mt-4 text-center text-sm">
                <button
                  type="button"
                  onClick={() => { setMfaChallenge(false); setMfaCode(""); setPassword(""); }}
                  className="text-gray-600 dark:text-gray-400 hover:underline"
                  data-testid="button-mfa-back"
                >
                  Back to sign in
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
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
                  : "Start your 7-day free trial. No credit card required."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "signup" && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="signup-first-name">First Name</Label>
                        <Input
                          id="signup-first-name"
                          placeholder="Jane"
                          value={firstName}
                          onChange={(e) => setFirstName(autoCapitalize(e.target.value))}
                          required
                          className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                          data-testid="input-first-name"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="signup-last-name">Last Name</Label>
                        <Input
                          id="signup-last-name"
                          placeholder="Smith"
                          value={lastName}
                          onChange={(e) => setLastName(autoCapitalize(e.target.value))}
                          required
                          className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                          data-testid="input-last-name"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="signup-practice-name">Practice Name</Label>
                      <Input
                        id="signup-practice-name"
                        type="text"
                        placeholder="Eye Care Associates"
                        value={practiceName}
                        onChange={(e) => setPracticeName(autoCapitalize(e.target.value))}
                        required
                        className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                        data-testid="input-practice-name"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="signup-street">Street Address</Label>
                      <Input
                        id="signup-street"
                        placeholder="123 Main Street"
                        value={street}
                        onChange={(e) => setStreet(autoCapitalize(e.target.value))}
                        required
                        className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                        data-testid="input-street"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="signup-suite">Suite / Unit</Label>
                      <Input
                        id="signup-suite"
                        placeholder="Suite 200"
                        value={suite}
                        onChange={(e) => setSuite(autoCapitalize(e.target.value))}
                        className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                        data-testid="input-suite"
                      />
                    </div>
                    <div className="grid grid-cols-6 gap-3">
                      <div className="col-span-3 space-y-1.5">
                        <Label htmlFor="signup-city">City</Label>
                        <Input
                          id="signup-city"
                          placeholder="Springfield"
                          value={city}
                          onChange={(e) => setCity(autoCapitalize(e.target.value))}
                          required
                          className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                          data-testid="input-city"
                        />
                      </div>
                      <div className="col-span-1 space-y-1.5">
                        <Label htmlFor="signup-state">State</Label>
                        <Select value={state} onValueChange={setState}>
                          <SelectTrigger id="signup-state" className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600" data-testid="select-state">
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
                        <Label htmlFor="signup-zip">ZIP Code</Label>
                        <Input
                          id="signup-zip"
                          placeholder="62701"
                          value={zip}
                          onChange={(e) => {
                            const v = e.target.value.replace(/[^\d-]/g, "");
                            if (v.length <= 10) setZip(v);
                          }}
                          required
                          maxLength={10}
                          className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                          data-testid="input-zip"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="signup-phone">Phone Number</Label>
                      <Input
                        id="signup-phone"
                        placeholder="(555) 123-4567"
                        value={phone}
                        onChange={(e) => setPhone(formatUSPhone(e.target.value))}
                        required
                        className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600"
                        data-testid="input-phone"
                      />
                    </div>

                    <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">Account credentials</p>
                    </div>
                  </>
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
                  disabled={loading || !signupFormValid}
                  data-testid="button-submit"
                >
                  {loading ? "Loading..." : mode === "login" ? "Sign In" : "Start Free Trial"}
                </Button>
              </form>

              <div className="mt-4 text-center text-sm">
                {mode === "login" ? (
                  <p className="text-gray-600 dark:text-gray-400">
                    Don't have an account?{" "}
                    <Link
                      href="/signup"
                      className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                      data-testid="link-signup"
                    >
                      Sign up
                    </Link>
                  </p>
                ) : (
                  <p className="text-gray-600 dark:text-gray-400">
                    Already have an account?{" "}
                    <Link
                      href="/login"
                      className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                      data-testid="link-login"
                    >
                      Sign in
                    </Link>
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-5" data-testid="section-trust-copy">
            <p className="text-sm text-gray-700 dark:text-gray-300">
              Otto Portal handles licensing and billing only.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
