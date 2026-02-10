import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import PortalHeader from "../components/portal-header";
import {
  Shield,
  Lock,
  Server,
  Monitor,
  Key,
  Download,
  CheckCircle,
  Building2,
  CreditCard,
  RefreshCw,
  HeartPulse,
  Eye,
  ArrowRight,
  UserPlus,
  ShoppingCart,
  Package,
  Zap,
} from "lucide-react";

export default function PortalLanding() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      <PortalHeader />

      <section className="py-20 px-6" data-testid="section-hero">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-4 py-2 rounded-full text-sm font-medium mb-6">
            <Shield className="h-4 w-4" />
            Office management, not patient data
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-gray-900 dark:text-white mb-6" data-testid="text-hero-headline">
            Your office management control plane
          </h1>
          <p className="text-lg md:text-xl text-gray-600 dark:text-gray-400 max-w-2xl mx-auto mb-10" data-testid="text-hero-subtext">
            Otto handles licensing, billing, and updates for your desktop software — while your patient data stays exactly where it belongs: in your office.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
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
        </div>
      </section>

      <section className="py-16 px-6 bg-gray-50 dark:bg-gray-900" data-testid="section-what-otto-does">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-gray-900 dark:text-white mb-4">
            What Otto Does
          </h2>
          <p className="text-center text-gray-600 dark:text-gray-400 mb-12 max-w-2xl mx-auto">
            Everything you need to manage your practice's software — nothing you don't.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6 text-center">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mx-auto mb-4">
                  <CreditCard className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Account & Billing Management</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Manage your subscription, billing details, and account settings in one place.
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6 text-center">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mx-auto mb-4">
                  <Key className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">License & Activation Management</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Generate activation codes and manage licenses for each office location.
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6 text-center">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mx-auto mb-4">
                  <RefreshCw className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Software Updates & Version Control</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Stay current with approved updates — on your schedule, not ours.
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6 text-center">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mx-auto mb-4">
                  <Monitor className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Support & Diagnostics Visibility</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Non-PHI diagnostics help our support team assist you proactively.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className="py-16 px-6 bg-white dark:bg-gray-950" data-testid="section-what-otto-never-touches">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-gray-900 dark:text-white mb-4">
            What Otto Never Touches
          </h2>
          <p className="text-center text-gray-600 dark:text-gray-400 mb-12 max-w-2xl mx-auto">
            We built Otto with a clear boundary between management and clinical data.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="w-14 h-14 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <Server className="h-7 w-7 text-green-600 dark:text-green-400" />
              </div>
              <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Local Patient Records</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Your patient records stay on your local systems — always.
              </p>
            </div>
            <div className="text-center">
              <div className="w-14 h-14 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <Lock className="h-7 w-7 text-green-600 dark:text-green-400" />
              </div>
              <h3 className="font-semibold text-gray-900 dark:text-white mb-2">No PHI Transmission</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                We don't host, access, or transmit protected health information.
              </p>
            </div>
            <div className="text-center">
              <div className="w-14 h-14 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <Zap className="h-7 w-7 text-green-600 dark:text-green-400" />
              </div>
              <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Independent Operations</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Your office runs independently — even if Otto is temporarily offline.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 px-6 bg-gray-50 dark:bg-gray-900" data-testid="section-how-it-works">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-gray-900 dark:text-white mb-12">
            How It Works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {[
              { step: 1, icon: UserPlus, title: "Create your account", desc: "Sign up on the web in under a minute" },
              { step: 2, icon: ShoppingCart, title: "Choose your subscription", desc: "Simple, transparent pricing per location" },
              { step: 3, icon: Package, title: "Get your installer + code", desc: "Receive your installer and activation code" },
              { step: 4, icon: Download, title: "Install and activate", desc: "Install locally and activate — you're done" },
            ].map(({ step, icon: Icon, title, desc }) => (
              <div key={step} className="text-center relative">
                <div className="w-12 h-12 bg-indigo-600 dark:bg-indigo-500 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-lg font-bold">
                  {step}
                </div>
                <Icon className="h-6 w-6 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
                <h3 className="font-semibold text-gray-900 dark:text-white mb-1">{title}</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 px-6 bg-white dark:bg-gray-950" data-testid="section-philosophy">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <div className="w-14 h-14 bg-indigo-100 dark:bg-indigo-900 rounded-full flex items-center justify-center mx-auto mb-4">
              <HeartPulse className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 dark:text-white mb-4">
              Our Philosophy
            </h2>
            <p className="text-gray-600 dark:text-gray-400">
              Otto is your control plane — not a data warehouse. We believe your practice data belongs to you.
            </p>
          </div>
          <div className="space-y-4">
            {[
              { icon: Server, text: "Your data stays in your office" },
              { icon: Zap, text: "No cloud dependency for daily operations" },
              { icon: Building2, text: "Transparent, location-based licensing" },
              { icon: RefreshCw, text: "Updates on your schedule, not ours" },
              { icon: Eye, text: "Non-PHI diagnostics only, with clear opt-in" },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-4 bg-gray-50 dark:bg-gray-900 rounded-lg px-6 py-4">
                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400 flex-shrink-0" />
                <span className="text-gray-800 dark:text-gray-200 font-medium">{text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 px-6 bg-indigo-600 dark:bg-indigo-900" data-testid="section-footer-cta">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-white mb-4">
            Ready to manage your practice with confidence?
          </h2>
          <p className="text-indigo-100 dark:text-indigo-200 mb-8 text-lg">
            Set up your account in minutes. Your patient data never leaves your office.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button
              size="lg"
              className="bg-white text-indigo-700 hover:bg-indigo-50 px-8"
              onClick={() => setLocation("/signup")}
              data-testid="button-footer-get-started"
            >
              Get Started
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="border-white text-white hover:bg-indigo-700 px-8"
              onClick={() => setLocation("/login")}
              data-testid="button-footer-sign-in"
            >
              Sign In
            </Button>
          </div>
        </div>
      </section>

      <footer className="bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 py-8 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Shield className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <span className="font-semibold text-gray-900 dark:text-white">Otto</span>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Office management and licensing for your practice. Your data stays local.
          </p>
        </div>
      </footer>
    </div>
  );
}
