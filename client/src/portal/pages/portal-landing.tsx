import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PortalHeader from "../components/portal-header";
import { usePortalAuth } from "../hooks/use-portal-auth";
import { ArrowRight, ClipboardList, Download, KeyRound, Server, Users } from "lucide-react";
import worklistPreview from "../../../../attached_assets/image_1760236403902.png";
import logoSymbol from "../assets/otto-symbol-logo.webp";

export default function PortalLanding() {
  const [, setLocation] = useLocation();
  const { user, isLoading } = usePortalAuth();

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      <PortalHeader />

      <main className="max-w-5xl mx-auto px-6 py-12 space-y-10">
        <section className="text-center space-y-4" data-testid="section-hero">
          <div className="mx-auto w-24 h-24 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-2 shadow-sm">
            <img
              src={logoSymbol}
              alt="Otto symbolic logo"
              className="w-full h-full object-contain rounded-xl"
              data-testid="image-portal-symbol-logo"
            />
          </div>
          <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">Otto Portal</p>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight">Otto is a desktop app that helps you track and manage jobs.</h1>
          <p className="text-lg text-gray-600 dark:text-gray-400 max-w-3xl mx-auto">
            Otto keeps your team in sync as jobs move through your office.
          </p>
          {!isLoading && user ? (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button
                size="lg"
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-8"
                onClick={() => setLocation("/dashboard")}
                data-testid="button-hero-go-to-dashboard"
              >
                Go to Dashboard
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button
                size="lg"
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-8"
                onClick={() => setLocation("/signup")}
                data-testid="button-hero-get-started"
              >
                Get Started
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="px-8 border-gray-300 dark:border-gray-700"
                onClick={() => setLocation("/login")}
                data-testid="button-hero-sign-in"
              >
                Sign In
              </Button>
            </div>
          )}
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="section-what-otto-is-does">
          <Card className="border-gray-200 dark:border-gray-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">What Otto is</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-gray-600 dark:text-gray-400 space-y-2">
              <p>A local desktop app for managing optical jobs in one shared office workflow.</p>
              <p>Built for daily use by front desk, lab coordination, and managers.</p>
            </CardContent>
          </Card>

          <Card className="border-gray-200 dark:border-gray-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">What Otto does</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
                <ClipboardList className="h-4 w-4 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                <p>Tracks job status across the full order lifecycle.</p>
              </div>
              <div className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Users className="h-4 w-4 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                <p>Keeps the team aligned with shared worklists and updates.</p>
              </div>
              <div className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Server className="h-4 w-4 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                <p>Stores patient data locally in your office systems only.</p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section data-testid="section-product-preview">
          <Card className="overflow-hidden border-gray-200 dark:border-gray-800">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Desktop app preview</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <img
                src={worklistPreview}
                alt="Otto desktop worklist view"
                className="w-full rounded-lg border border-gray-200 dark:border-gray-700"
                data-testid="image-app-preview"
              />
            </CardContent>
          </Card>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="section-at-a-glance">
          <Card className="border-gray-200 dark:border-gray-800">
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 mb-2">
                <KeyRound className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <p className="font-semibold">Licensing</p>
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Create offices and manage activation codes.</p>
            </CardContent>
          </Card>

          <Card className="border-gray-200 dark:border-gray-800">
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 mb-2">
                <Download className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <p className="font-semibold">Desktop downloads</p>
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Download the correct installer for your office computer.</p>
            </CardContent>
          </Card>
        </section>

        <section data-testid="section-data-trust">
          <Card className="border-green-200 dark:border-green-900 bg-green-50 dark:bg-green-950/30">
            <CardContent className="py-5">
              <div className="flex items-start gap-3">
                <Server className="h-5 w-5 text-green-700 dark:text-green-300 mt-0.5" />
                <div>
                  <p className="font-semibold text-green-900 dark:text-green-200">PHI stays local</p>
                  <p className="text-sm text-green-800 dark:text-green-300 mt-1">
                    Patient data stays on your local office systems. The portal handles licensing only.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
