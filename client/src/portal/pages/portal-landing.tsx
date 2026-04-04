import { useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import PortalHeader from "../components/portal-header";
import { usePortalAuth } from "../hooks/use-portal-auth";
import {
  ArrowRight,
  AlertTriangle,
  Bell,
  BarChart3,
  CheckCircle,
  ClipboardList,
  Globe,
  MessageSquare,
  Server,
  SlidersHorizontal,
  Star,
  Users,
  X,
} from "lucide-react";
import worklistPreview from "../../../../attached_assets/image_1760236403902.png";
import logoWithText from "../assets/logo-with-text.png";

export default function PortalLanding() {
  const [, setLocation] = useLocation();
  const { user, isLoading } = usePortalAuth();

  useEffect(() => {
    if (!isLoading && user) {
      setLocation("/dashboard");
    }
  }, [isLoading, user, setLocation]);

  if (!isLoading && user) return null;

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      <PortalHeader />

      <main>
        {/* ── Hero ────────────────────────────────────────────── */}
        <section className="max-w-4xl mx-auto px-6 pt-16 pb-12 text-center" data-testid="section-hero">
          <div className="mx-auto w-56 mb-8">
            <img
              src={logoWithText}
              alt="Otto Job Tracker"
              className="w-full h-auto object-contain"
              data-testid="image-portal-symbol-logo"
            />
          </div>

          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight">
            Stop losing track of optical orders.
          </h1>
          <p className="mt-4 text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
            Otto replaces tray notes, Excel sheets, and hallway check-ins with a shared
            worklist your entire team can see in real time.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-8">
            <Button
              size="lg"
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-8"
              onClick={() => setLocation("/signup")}
              data-testid="button-hero-get-started"
            >
              Start Free Trial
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
          <p className="mt-3 text-sm text-gray-500">14-day free trial. No credit card required.</p>
        </section>

        {/* ── Before / After ─────────────────────────────────── */}
        <section className="bg-gray-50 dark:bg-gray-900/50 py-16" data-testid="section-before-after">
          <div className="max-w-5xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Before */}
            <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-gray-900 p-6">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-red-600 dark:text-red-400 mb-4">
                Before Otto
              </h3>
              <ul className="space-y-3 text-sm text-gray-700 dark:text-gray-300">
                {[
                  "Staff constantly crowding the lab to read tray notes",
                  "Putting patients on hold to call labs for ETAs",
                  "Excel sheets that half the team can't access",
                  "Orders slipping through the cracks with no alerts",
                  "No single place for notes that everyone uses",
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <X className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* After */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-gray-900 p-6">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400 mb-4">
                With Otto
              </h3>
              <ul className="space-y-3 text-sm text-gray-700 dark:text-gray-300">
                {[
                  "Anyone in the office can look up an order in seconds",
                  "Overdue alerts so nothing sits forgotten",
                  "Shared notes — everything in one designated spot",
                  "Remote managers can see the full picture without being on-site",
                  "Staff enters orders immediately; you process them later",
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <CheckCircle className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── Product Preview ────────────────────────────────── */}
        <section className="max-w-5xl mx-auto px-6 py-16" data-testid="section-product-preview">
          <div className="text-center mb-8">
            <h2 className="text-2xl md:text-3xl font-bold">One worklist your whole team shares</h2>
            <p className="mt-2 text-gray-600 dark:text-gray-400">
              See every order, its status, who created it, and when it was last updated.
            </p>
          </div>
          <div className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-lg">
            <img
              src={worklistPreview}
              alt="Otto desktop worklist view"
              className="w-full"
              data-testid="image-app-preview"
            />
          </div>
        </section>

        {/* ── Features Grid ──────────────────────────────────── */}
        <section className="bg-gray-50 dark:bg-gray-900/50 py-16" data-testid="section-features">
          <div className="max-w-5xl mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-bold text-center mb-10">
              Built for how optical teams actually work
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: ClipboardList,
                  title: "Real-time worklist",
                  desc: "Everyone sees the same job statuses. Update once, visible everywhere.",
                },
                {
                  icon: Bell,
                  title: "Overdue alerts",
                  desc: "Get notified when an order sits too long. Never let one slip through the cracks.",
                },
                {
                  icon: SlidersHorizontal,
                  title: "Customizable columns",
                  desc: "Add columns for supplier, frame description, or anything your office needs.",
                },
                {
                  icon: Globe,
                  title: "Ship-to-patient tracking",
                  desc: "Track direct-to-patient orders without a separate spreadsheet.",
                },
                {
                  icon: MessageSquare,
                  title: "Shared notes",
                  desc: "One designated place for order notes. No more hunting through trays or sticky notes.",
                },
                {
                  icon: BarChart3,
                  title: "Analytics",
                  desc: "See completion times, job volumes, and bottlenecks at a glance.",
                },
              ].map((f, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5"
                >
                  <f.icon className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mb-3" />
                  <h3 className="font-semibold text-sm mb-1">{f.title}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Testimonials ───────────────────────────────────── */}
        <section className="max-w-5xl mx-auto px-6 py-16" data-testid="section-testimonials">
          <h2 className="text-2xl md:text-3xl font-bold text-center mb-10">
            What optical teams are saying
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                quote:
                  "The worst feeling in optical is a patient calling about an order that was never placed. Otto really helps eliminate those moments.",
                highlight: true,
              },
              {
                quote:
                  "We had a backorder last week. Otto flagged it as overdue and the notes feature meant everything we did with that order was in one spot.",
              },
              {
                quote:
                  "It really beats keeping up with an Excel sheet. We love how customizable everything is to how our office runs.",
              },
            ].map((t, i) => (
              <div
                key={i}
                className={`rounded-xl border p-6 ${
                  t.highlight
                    ? "border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/30"
                    : "border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900"
                }`}
              >
                <Star className="h-4 w-4 text-amber-400 mb-3" />
                <p className="text-sm text-gray-700 dark:text-gray-300 italic leading-relaxed">
                  "{t.quote}"
                </p>
                <p className="mt-4 text-xs text-gray-500 dark:text-gray-500 font-medium">
                  — Optical Manager, Optometry Practice
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Pricing ────────────────────────────────────────── */}
        <section className="bg-gray-50 dark:bg-gray-900/50 py-16" data-testid="section-pricing" id="pricing">
          <div className="max-w-4xl mx-auto px-6 text-center">
            <h2 className="text-2xl md:text-3xl font-bold mb-2">Simple, transparent pricing</h2>
            <p className="text-gray-600 dark:text-gray-400 mb-10">
              Unlimited users. All features included. No per-seat charges.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Founding 25 */}
              <div className="relative rounded-xl border-2 border-indigo-500 bg-white dark:bg-gray-900 p-6 shadow-md">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-indigo-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                  Limited spots
                </div>
                <h3 className="font-bold text-lg mt-2">Founding 25</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">First 25 offices</p>
                <div className="mt-4 mb-6">
                  <span className="text-4xl font-bold">$45</span>
                  <span className="text-gray-500 dark:text-gray-400">/mo</span>
                </div>
                <ul className="text-sm text-gray-600 dark:text-gray-300 space-y-2 text-left mb-6">
                  {["Unlimited users", "All features", "14-day free trial", "Locked-in rate forever"].map((f, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <CheckCircle className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={() => setLocation("/signup")}
                >
                  Start Free Trial
                </Button>
              </div>

              {/* Early Adopter */}
              <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6">
                <h3 className="font-bold text-lg mt-2">Early Adopter</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Next 50 offices</p>
                <div className="mt-4 mb-6">
                  <span className="text-4xl font-bold">$55</span>
                  <span className="text-gray-500 dark:text-gray-400">/mo</span>
                </div>
                <ul className="text-sm text-gray-600 dark:text-gray-300 space-y-2 text-left mb-6">
                  {["Unlimited users", "All features", "14-day free trial", "Locked-in rate forever"].map((f, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <CheckCircle className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setLocation("/signup")}
                >
                  Start Free Trial
                </Button>
              </div>

              {/* Standard */}
              <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6">
                <h3 className="font-bold text-lg mt-2">Standard</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Full price</p>
                <div className="mt-4 mb-6">
                  <span className="text-4xl font-bold">$79</span>
                  <span className="text-gray-500 dark:text-gray-400">/mo</span>
                </div>
                <ul className="text-sm text-gray-600 dark:text-gray-300 space-y-2 text-left mb-6">
                  {["Unlimited users", "All features", "14-day free trial"].map((f, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <CheckCircle className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setLocation("/signup")}
                >
                  Start Free Trial
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* ── Data Trust ─────────────────────────────────────── */}
        <section className="max-w-5xl mx-auto px-6 py-12" data-testid="section-data-trust">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-6">
            <div className="flex items-start gap-3">
              <Server className="h-5 w-5 text-emerald-700 dark:text-emerald-300 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">Patient data stays local</p>
                <p className="text-sm text-emerald-800 dark:text-emerald-300 mt-1">
                  Otto runs on your office computer. Patient data never leaves your network.
                  The portal handles licensing and billing only.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Final CTA ──────────────────────────────────────── */}
        <section className="bg-indigo-600 dark:bg-indigo-900 py-16 text-center" data-testid="section-final-cta">
          <div className="max-w-3xl mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-4">
              Ready to stop tracking orders on paper?
            </h2>
            <p className="text-indigo-100 mb-8">
              Join the optical teams already using Otto to keep every order visible and on track.
            </p>
            <Button
              size="lg"
              className="bg-white text-indigo-700 hover:bg-indigo-50 px-10 font-semibold"
              onClick={() => setLocation("/signup")}
            >
              Start Your Free Trial
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
