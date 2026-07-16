import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { CheckCircle, XCircle, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getCsrfHeader } from "@/lib/queryClient";

type Status = "verifying" | "success" | "already_verified" | "error";

export default function PortalVerifyEmail() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<Status>("verifying");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    if (!token) {
      setStatus("error");
      setErrorMessage("No verification token found in this link.");
      return;
    }

    fetch("/portal/api/auth/verify-email", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", ...getCsrfHeader(document.cookie) },
      body: JSON.stringify({ token }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && data.alreadyVerified) {
          setStatus("already_verified");
        } else if (data.ok) {
          setStatus("success");
        } else {
          setStatus("error");
          setErrorMessage(data.error || "Verification failed.");
        }
      })
      .catch(() => {
        setStatus("error");
        setErrorMessage("Something went wrong. Please try again.");
      });
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardContent className="pt-10 pb-10 text-center">
          {status === "verifying" && (
            <>
              <Loader2 className="h-12 w-12 animate-spin text-indigo-600 mx-auto mb-4" />
              <h1 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Verifying your email…</h1>
              <p className="text-gray-500">Just a moment.</p>
            </>
          )}

          {status === "success" && (
            <>
              <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
              <h1 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Email verified!</h1>
              <p className="text-gray-500 mb-6">Your email address has been confirmed. You're all set.</p>
              <Button
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => setLocation("/dashboard")}
                data-testid="button-go-to-dashboard"
              >
                Go to Dashboard
              </Button>
            </>
          )}

          {status === "already_verified" && (
            <>
              <CheckCircle className="h-12 w-12 text-green-400 mx-auto mb-4" />
              <h1 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Already verified</h1>
              <p className="text-gray-500 mb-6">Your email address is already confirmed.</p>
              <Button
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => setLocation("/dashboard")}
                data-testid="button-go-to-dashboard"
              >
                Go to Dashboard
              </Button>
            </>
          )}

          {status === "error" && (
            <>
              <XCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
              <h1 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Verification failed</h1>
              <p className="text-gray-500 mb-6">{errorMessage}</p>
              <div className="flex flex-col gap-2">
                <Button
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={() => {
                    fetch("/portal/api/auth/resend-verification", {
                      method: "POST",
                      credentials: "include",
                      headers: getCsrfHeader(document.cookie),
                    }).catch(() => {});
                    setLocation("/dashboard");
                  }}
                  data-testid="button-resend-verification"
                >
                  <Mail className="h-4 w-4 mr-2" />
                  Resend Verification Email
                </Button>
                <Button variant="ghost" onClick={() => setLocation("/dashboard")} data-testid="button-back-dashboard">
                  Back to Dashboard
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
