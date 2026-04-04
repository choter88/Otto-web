import { useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import PortalHeader from "../components/portal-header";
import { usePortalAuth } from "../hooks/use-portal-auth";
import {
  ArrowRight,
  Bell,
  BarChart3,
  CheckCircle,
  ClipboardList,
  Globe,
  MessageSquare,
  Server,
  SlidersHorizontal,
  Star,
  Tag,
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
        <section
          className="relative overflow-hidden bg-gradient-to-b from-indigo-50 via-white to-white dark:from-indigo-950/30 dark:via-gray-950 dark:to-gray-950"
          data-testid="section-hero"
        >
          {/* Subtle decorative circles */}
          <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-indigo-100/40 dark:bg-indigo-900/10 blur-3xl" />
          <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full bg-emerald-100/30 dark:bg-emerald-900/10 blur-3xl" />

          <div className="relative max-w-4xl mx-auto px-6 pt-20 pb-16 text-center">
            <div className="mx-auto w-56 mb-10">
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
            <p className="mt-5 text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed">
              Otto replaces tray notes, Excel sheets, and hallway check-ins with a shared
              worklist your entire team can see in real time.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-10">
              <Button
                size="lg"
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 shadow-lg shadow-indigo-200 dark:shadow-none"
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
            <p className="mt-4 text-sm text-gray-500">14-day free trial. No credit card required.</p>
          </div>
        </section>

        {/* ── Before / After ─────────────────────────────────── */}
        <section className="py-20 bg-white dark:bg-gray-950" data-testid="section-before-after">
          <div className="max-w-5xl mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-bold text-center mb-4">
              Sound familiar?
            </h2>
            <p className="text-center text-gray-500 dark:text-gray-400 mb-12 max-w-2xl mx-auto">
              Optical teams spend hours every week managing orders with tools that weren't built for it.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Before */}
              <div className="rounded-2xl border border-red-100 dark:border-red-900/40 bg-red-50/50 dark:bg-red-950/20 p-7">
                <div className="inline-flex items-center gap-2 text-red-600 dark:text-red-400 mb-5">
                  <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900/50 flex items-center justify-center">
                    <X className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-semibold uppercase tracking-wide">Before Otto</span>
                </div>
                <ul className="space-y-3.5 text-sm text-gray-700 dark:text-gray-300">
                  {[
                    "Staff constantly crowding the lab to read tray notes",
                    "Putting patients on hold to call labs for ETAs",
                    "Excel sheets that half the team can't access",
                    "Orders slipping through the cracks with no alerts",
                    "No single place for notes that everyone uses",
                  ].map((item, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-red-300 dark:bg-red-600 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* After */}
              <div className="rounded-2xl border border-emerald-100 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/20 p-7">
                <div className="inline-flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-5">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center">
                    <CheckCircle className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-semibold uppercase tracking-wide">With Otto</span>
                </div>
                <ul className="space-y-3.5 text-sm text-gray-700 dark:text-gray-300">
                  {[
                    "Anyone in the office can look up an order in seconds",
                    "Overdue alerts so nothing sits forgotten",
                    "Shared notes — everything in one designated spot",
                    "Remote managers can see the full picture without being on-site",
                    "Staff enters orders immediately; you process them later",
                  ].map((item, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <CheckCircle className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── Product Preview ────────────────────────────────── */}
        <section
          className="py-20 bg-gradient-to-b from-gray-50 to-white dark:from-gray-900/50 dark:to-gray-950"
          data-testid="section-product-preview"
        >
          <div className="max-w-5xl mx-auto px-6">
            <div className="text-center mb-10">
              <h2 className="text-2xl md:text-3xl font-bold">One worklist your whole team shares</h2>
              <p className="mt-3 text-gray-600 dark:text-gray-400 max-w-xl mx-auto">
                See every order, its status, who created it, and when it was last updated — from any computer in the office.
              </p>
            </div>
            <div className="rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-xl shadow-gray-200/50 dark:shadow-none">
              <video
                autoPlay
                loop
                muted
                playsInline
                className="w-full"
                data-testid="video-app-preview"
              >
                <source src="/demo-video.mp4" type="video/mp4" />
                {/* Fallback to static image if video fails */}
                <img
                  src={worklistPreview}
                  alt="Otto desktop worklist view"
                  className="w-full"
                />
              </video>
            </div>
          </div>
        </section>

        {/* ── Features Grid ──────────────────────────────────── */}
        <section className="py-20 bg-white dark:bg-gray-950" data-testid="section-features">
          <div className="max-w-5xl mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-bold text-center mb-3">
              Built for how optical teams actually work
            </h2>
            <p className="text-center text-gray-500 dark:text-gray-400 mb-12 max-w-2xl mx-auto">
              Every feature was designed around the daily workflow of optometry offices.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: ClipboardList,
                  title: "Real-time worklist",
                  desc: "Everyone sees the same job statuses. Update once, visible everywhere.",
                  color: "bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400",
                },
                {
                  icon: Bell,
                  title: "Overdue alerts",
                  desc: "Get notified when an order sits too long. Never let one slip through the cracks.",
                  color: "bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400",
                },
                {
                  icon: SlidersHorizontal,
                  title: "Customizable columns",
                  desc: "Add columns for supplier, frame description, or anything your office needs.",
                  color: "bg-violet-50 dark:bg-violet-950/30 text-violet-600 dark:text-violet-400",
                },
                {
                  icon: Globe,
                  title: "Ship-to-patient tracking",
                  desc: "Track direct-to-patient orders without a separate spreadsheet.",
                  color: "bg-cyan-50 dark:bg-cyan-950/30 text-cyan-600 dark:text-cyan-400",
                },
                {
                  icon: MessageSquare,
                  title: "Shared notes",
                  desc: "One designated place for order notes. No more hunting through trays or sticky notes.",
                  color: "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400",
                },
                {
                  icon: BarChart3,
                  title: "Analytics",
                  desc: "See completion times, job volumes, and bottlenecks at a glance.",
                  color: "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400",
                },
              ].map((f, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900 p-6 hover:shadow-md transition-shadow"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 ${f.color}`}>
                    <f.icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-semibold mb-1.5">{f.title}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Testimonials ───────────────────────────────────── */}
        <section
          className="py-20 bg-gradient-to-b from-indigo-50/50 to-white dark:from-indigo-950/20 dark:to-gray-950"
          data-testid="section-testimonials"
        >
          <div className="max-w-5xl mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-bold text-center mb-3">
              What optical teams are saying
            </h2>
            <p className="text-center text-gray-500 dark:text-gray-400 mb-12">
              Real feedback from practices using Otto every day.
            </p>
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
                  className={`rounded-2xl p-6 ${
                    t.highlight
                      ? "bg-indigo-600 dark:bg-indigo-700 text-white shadow-lg shadow-indigo-200 dark:shadow-none"
                      : "border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900"
                  }`}
                >
                  <div className="flex gap-0.5 mb-4">
                    {[...Array(5)].map((_, j) => (
                      <Star key={j} className={`h-4 w-4 ${t.highlight ? "text-amber-300 fill-amber-300" : "text-amber-400 fill-amber-400"}`} />
                    ))}
                  </div>
                  <p className={`text-sm leading-relaxed ${t.highlight ? "text-indigo-50" : "text-gray-700 dark:text-gray-300"}`}>
                    "{t.quote}"
                  </p>
                  <p className={`mt-5 text-xs font-medium ${t.highlight ? "text-indigo-200" : "text-gray-500"}`}>
                    — Optical Manager, Optometry Practice
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Pricing ────────────────────────────────────────── */}
        <section className="py-20 bg-white dark:bg-gray-950" data-testid="section-pricing" id="pricing">
          <div className="max-w-2xl mx-auto px-6 text-center">
            <h2 className="text-2xl md:text-3xl font-bold mb-3">Simple, transparent pricing</h2>
            <p className="text-gray-600 dark:text-gray-400 mb-10">
              One plan. Unlimited users. Every feature included.
            </p>

            {/* Single price card */}
            <div className="rounded-2xl border-2 border-indigo-200 dark:border-indigo-800 bg-white dark:bg-gray-900 p-8 shadow-lg shadow-indigo-100/50 dark:shadow-none text-center">
              <h3 className="font-bold text-lg">Otto for your office</h3>
              <div className="mt-4 mb-2">
                <span className="text-5xl font-bold">$79</span>
                <span className="text-gray-500 dark:text-gray-400 text-lg">/mo</span>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">per office, billed monthly</p>

              <ul className="text-sm text-gray-700 dark:text-gray-300 space-y-3 text-left max-w-xs mx-auto mb-8">
                {[
                  "Unlimited users and computers",
                  "All features included",
                  "14-day free trial",
                  "No credit card required to start",
                  "Data stays on your local network",
                ].map((f, i) => (
                  <li key={i} className="flex items-center gap-2.5">
                    <CheckCircle className="h-4 w-4 text-indigo-500 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>

              <Button
                size="lg"
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-200 dark:shadow-none"
                onClick={() => setLocation("/signup")}
              >
                Start Free Trial
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>

            {/* Founding office discount note */}
            <div className="mt-8 rounded-xl bg-gradient-to-r from-indigo-50 to-violet-50 dark:from-indigo-950/30 dark:to-violet-950/30 border border-indigo-100 dark:border-indigo-900/50 p-5">
              <div className="flex items-start gap-3 text-left">
                <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center shrink-0 mt-0.5">
                  <Tag className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                  <p className="font-semibold text-sm text-indigo-900 dark:text-indigo-200">
                    Early adopter discounts available
                  </p>
                  <p className="text-sm text-indigo-700 dark:text-indigo-300 mt-1 leading-relaxed">
                    We're recruiting our first <strong>25 founding offices</strong> at a locked-in rate of <strong>$45/mo</strong>,
                    and our next <strong>50 offices</strong> at <strong>$55/mo</strong> — forever. Ask us for a coupon code.
                  </p>
                  <a
                    href="mailto:hello@ottojobtracker.com?subject=Founding office discount"
                    className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline mt-2"
                  >
                    Request a coupon code
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Data Trust ─────────────────────────────────────── */}
        <section className="max-w-5xl mx-auto px-6 py-12" data-testid="section-data-trust">
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-6">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center shrink-0">
                <Server className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
              </div>
              <div>
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">Patient data stays local</p>
                <p className="text-sm text-emerald-800 dark:text-emerald-300 mt-1 leading-relaxed">
                  Otto runs on your office computer. Patient data never leaves your network.
                  The portal handles licensing and billing only.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Final CTA ──────────────────────────────────────── */}
        <section className="bg-indigo-600 dark:bg-indigo-900 py-20 text-center" data-testid="section-final-cta">
          <div className="max-w-3xl mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-4">
              Ready to stop tracking orders on paper?
            </h2>
            <p className="text-indigo-100 mb-8 leading-relaxed">
              Join the optical teams already using Otto to keep every order visible and on track.
            </p>
            <Button
              size="lg"
              className="bg-white text-indigo-700 hover:bg-indigo-50 px-10 font-semibold shadow-lg shadow-indigo-900/30"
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
