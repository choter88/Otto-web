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
  Eye,
  ArrowRight,
  UserPlus,
  ShoppingCart,
  Package,
  ClipboardList,
  Users,
  Bell,
  BarChart3,
  Search,
  Clock,
  Glasses,
  Layers,
  FileText,
} from "lucide-react";

export default function PortalLanding() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      <PortalHeader />

      <section className="py-20 px-6" data-testid="section-hero">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-4 py-2 rounded-full text-sm font-medium mb-6">
            <Glasses className="h-4 w-4" />
            Built for optometry practices
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-gray-900 dark:text-white mb-6" data-testid="text-hero-headline">
            Job tracking that runs in your office, not in the cloud
          </h1>
          <p className="text-lg md:text-xl text-gray-600 dark:text-gray-400 max-w-2xl mx-auto mb-10" data-testid="text-hero-subtext">
            Otto is a desktop application for managing glasses orders from intake to pickup. Track every job, keep your team in sync, and keep patient data exactly where it belongs — on your local systems.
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
            Everything your practice needs to manage jobs
          </h2>
          <p className="text-center text-gray-600 dark:text-gray-400 mb-12 max-w-2xl mx-auto">
            From the moment a patient orders glasses to the moment they pick them up — Otto keeps your whole team on the same page.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mb-4">
                  <ClipboardList className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Job & Order Tracking</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Track glasses, contacts, sunglasses, and specialty orders through every stage — from creation to pickup.
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mb-4">
                  <Layers className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Custom Workflows</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Define your own job types, statuses, and destinations. Otto adapts to how your office actually works.
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mb-4">
                  <Users className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Team Collaboration</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Role-based access for owners, managers, and staff. Everyone sees what they need, nothing they don't.
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mb-4">
                  <Bell className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Notifications & Alerts</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Get notified about status changes, overdue jobs, and comments. Optional SMS reminders for patients.
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mb-4">
                  <BarChart3 className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Analytics & Reporting</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  See completion rates, turnaround times, and trends. Understand your workflow without spreadsheets.
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mb-4">
                  <Search className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Fast Search & Filters</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Find any job instantly by patient name or tray number. Filter by status, type, or destination.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className="py-16 px-6 bg-white dark:bg-gray-950" data-testid="section-data-ownership">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-gray-900 dark:text-white mb-4">
            Your data stays in your office
          </h2>
          <p className="text-center text-gray-600 dark:text-gray-400 mb-12 max-w-2xl mx-auto">
            Otto runs locally on your office computer. Patient information never leaves your building.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="w-14 h-14 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <Server className="h-7 w-7 text-green-600 dark:text-green-400" />
              </div>
              <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Local-First Architecture</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                All patient and job data is stored on your office systems. No cloud databases, no third-party hosting.
              </p>
            </div>
            <div className="text-center">
              <div className="w-14 h-14 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <Lock className="h-7 w-7 text-green-600 dark:text-green-400" />
              </div>
              <h3 className="font-semibold text-gray-900 dark:text-white mb-2">No PHI in the Cloud</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                We never host, access, or transmit protected health information. Your patient records are yours alone.
              </p>
            </div>
            <div className="text-center">
              <div className="w-14 h-14 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-4">
                <Clock className="h-7 w-7 text-green-600 dark:text-green-400" />
              </div>
              <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Works Without Internet</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Otto runs independently. Your office keeps working even if the internet goes down.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 px-6 bg-gray-50 dark:bg-gray-900" data-testid="section-portal-role">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-4 py-2 rounded-full text-sm font-medium mb-4">
              <Shield className="h-4 w-4" />
              About this portal
            </div>
            <h2 className="text-3xl font-bold text-gray-900 dark:text-white mb-4">
              The portal handles licensing and billing — nothing else
            </h2>
            <p className="text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
              This website is where you manage your Otto subscription, activation codes, and software updates. It never sees your patient data.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6 text-center">
                <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mx-auto mb-3">
                  <CreditCard className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-sm text-gray-900 dark:text-white mb-1">Billing</h3>
                <p className="text-xs text-gray-600 dark:text-gray-400">Manage your subscription and payment</p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6 text-center">
                <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mx-auto mb-3">
                  <Key className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-sm text-gray-900 dark:text-white mb-1">Licensing</h3>
                <p className="text-xs text-gray-600 dark:text-gray-400">Activation codes for each office</p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6 text-center">
                <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mx-auto mb-3">
                  <RefreshCw className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-sm text-gray-900 dark:text-white mb-1">Updates</h3>
                <p className="text-xs text-gray-600 dark:text-gray-400">Stay current on your schedule</p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6 text-center">
                <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900 rounded-lg flex items-center justify-center mx-auto mb-3">
                  <Monitor className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                </div>
                <h3 className="font-semibold text-sm text-gray-900 dark:text-white mb-1">Support</h3>
                <p className="text-xs text-gray-600 dark:text-gray-400">Non-PHI diagnostics for proactive help</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className="py-16 px-6 bg-white dark:bg-gray-950" data-testid="section-how-it-works">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-gray-900 dark:text-white mb-12">
            Get up and running in minutes
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {[
              { step: 1, icon: UserPlus, title: "Create your account", desc: "Sign up here on the portal — takes under a minute" },
              { step: 2, icon: ShoppingCart, title: "Choose your plan", desc: "Simple, transparent pricing per office location" },
              { step: 3, icon: Package, title: "Get your installer + code", desc: "Download the desktop app and receive your activation code" },
              { step: 4, icon: Download, title: "Install and activate", desc: "Install Otto on your office computer and enter your code — done" },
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

      <section className="py-16 px-6 bg-gray-50 dark:bg-gray-900" data-testid="section-philosophy">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <div className="w-14 h-14 bg-indigo-100 dark:bg-indigo-900 rounded-full flex items-center justify-center mx-auto mb-4">
              <Eye className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 dark:text-white mb-4">
              Built for practices that value ownership
            </h2>
            <p className="text-gray-600 dark:text-gray-400">
              We're not another cloud platform that holds your data hostage. Otto is software you install and control.
            </p>
          </div>
          <div className="space-y-4">
            {[
              "Patient data never leaves your office",
              "No cloud dependency for daily operations",
              "Transparent, per-location licensing",
              "Updates on your schedule — never forced",
              "Non-PHI diagnostics only, with clear opt-in",
              "Your office keeps running even if we go offline",
            ].map((text) => (
              <div key={text} className="flex items-center gap-4 bg-white dark:bg-gray-800 rounded-lg px-6 py-4">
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
            Ready to simplify your job tracking?
          </h2>
          <p className="text-indigo-100 dark:text-indigo-200 mb-8 text-lg">
            Create your account, download the app, and start tracking orders in minutes. Your patient data stays in your office — always.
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

      <footer className="bg-white dark:bg-gray-950 border-t border-gray-200 dark:border-gray-800 py-8 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Glasses className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <span className="font-semibold text-gray-900 dark:text-white">Otto</span>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Desktop job tracking for optometry practices. Your data stays local.
          </p>
        </div>
      </footer>
    </div>
  );
}
