import { useEffect } from "react";
import { useLocation, Link } from "wouter";
import { Button } from "@/components/ui/button";
import PortalHeader from "../components/portal-header";
import { usePortalAuth } from "../hooks/use-portal-auth";
import {
  ArrowRight,
  Bell,
  CheckCircle,
  ClipboardList,
  Download,
  Globe,
  MessageSquare,
  Play,
  Server,
  SlidersHorizontal,
  Star,
  Tablet,
  Wifi,
  X,
} from "lucide-react";
import worklistPreview from "../../../../attached_assets/image_1760236403902.png";
import logoWithText from "../assets/logo-with-text.png";

const FAQ_ITEMS = [
  {
    q: "Do I need IT or a server to set this up?",
    a: "No, but Otto works fine if you have either. Out of the box, Otto installs like any desktop app and runs on a regular office computer — no server, no IT call. If you do have IT, they can deploy or back it up however they prefer.",
  },
  {
    q: "Does Otto work for multi-location practices?",
    a: "Yes — as long as each location runs its optical independently. Each location installs its own Host and manages its own jobs. Otto isn't designed for shared queues across locations.",
  },
  {
    q: "What happens if the Host computer is turned off?",
    a: "Clients pause until the Host is back. Otto is built around one source of truth so two staff can't accidentally save conflicting changes — by design. We recommend leaving the Host machine on during business hours.",
  },
  {
    q: "Can I import our existing orders from Excel?",
    a: "Yes. Otto supports CSV import during setup or any time after.",
  },
  {
    q: "What data does Otto send to your servers?",
    a: "No patient information, ever. PHI lives entirely on your office computer. Otto sends a daily license check and anonymous product usage signals so we know which features get used and where to invest. Nothing personal, nothing about your patients, nothing about your orders.",
  },
  {
    q: "Can I use Otto from home?",
    a: "Otto runs on your office's local network. Remote viewing is possible if your IT sets up a VPN, but Otto itself is in-office by design.",
  },
  {
    q: "What happens after the 7-day trial?",
    a: "Pick a plan or stop. No credit card on file means no surprise charge.",
  },
];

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
    <div className="min-h-screen bg-white dark:bg-gray-950 text-otto-ink dark:text-gray-100">
      <PortalHeader />
      {/* Legacy web app users */}
      <div className="bg-gray-50 dark:bg-gray-900 border-b border-otto-hairline px-4 py-2 text-center">
        <a
          href="/auth"
          onClick={(e) => { e.preventDefault(); window.location.href = "/auth"; }}
          className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
        >
          Legacy web app user? Click here to sign in
        </a>
      </div>
      <main>
        {/* ── Hero ────────────────────────────────────────────── */}
        <section
          className="relative overflow-hidden bg-gradient-to-b from-[var(--otto-indigo-soft)] via-white to-white dark:from-indigo-950/30 dark:via-gray-950 dark:to-gray-950"
          data-testid="section-hero"
        >
          <div className="relative max-w-4xl mx-auto px-6 pt-20 pb-16 text-center">
            <div className="mx-auto w-56 mb-10">
              <img
                src={logoWithText}
                alt="Otto Job Tracker — optical order management software for optometry practices"
                className="w-full h-auto object-contain"
                data-testid="image-portal-symbol-logo"
              />
            </div>

            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-otto-indigo mb-5">
              For private optometry practices
            </p>

            <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight leading-[1.1] text-otto-ink dark:text-gray-100">
              Stop losing track of optical orders.
            </h1>
            <p className="mt-5 text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed">
              Otto replaces tray notes, Excel sheets, and hallway check-ins with a shared
              worklist every workstation in your office sees in real time.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-10">
              <Button
                size="lg"
                className="bg-otto-indigo hover:bg-otto-indigo-strong text-white px-8 shadow-otto-sm"
                asChild
                data-testid="button-hero-get-started"
              >
                <Link href="/signup">
                  Start Free Trial
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="px-8 border-otto-hairline text-otto-indigo dark:text-otto-indigo hover:bg-[var(--otto-indigo-soft)]"
                asChild
                data-testid="button-hero-try-demo"
              >
                <Link href="/demo">
                  <Play className="h-4 w-4 mr-2" />
                  Try Interactive Demo
                </Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-otto-ink-muted">
              7-day free trial. No credit card. Works on your office network — no server or IT needed.
            </p>
          </div>
        </section>

        {/* ── Before / After ─────────────────────────────────── */}
        <section className="py-20 bg-otto-paper dark:bg-gray-900/50 border-y border-otto-hairline" data-testid="section-before-after">
          <div className="max-w-5xl mx-auto px-6">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-center mb-4 text-otto-ink dark:text-gray-100">
              Sound familiar?
            </h2>
            <p className="text-center text-otto-ink-muted dark:text-gray-400 mb-12 max-w-2xl mx-auto">
              Optical teams spend hours every week managing orders with tools that weren't built for it.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Before */}
              <div className="rounded-lg bg-white dark:bg-gray-900 border border-otto-hairline p-7 shadow-otto-sm">
                <div className="inline-flex items-center gap-2 mb-5">
                  <div className="w-7 h-7 rounded-md bg-red-500/10 flex items-center justify-center">
                    <X className="h-4 w-4 text-red-500" />
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">Before Otto</span>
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
                      <X className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* After */}
              <div className="rounded-lg bg-white dark:bg-gray-900 border border-otto-hairline p-7 shadow-otto-sm">
                <div className="inline-flex items-center gap-2 mb-5">
                  <div className="w-7 h-7 rounded-md bg-otto-emerald/10 flex items-center justify-center">
                    <CheckCircle className="h-4 w-4 text-otto-emerald" />
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-otto-emerald">With Otto</span>
                </div>
                <ul className="space-y-3.5 text-sm text-gray-700 dark:text-gray-300">
                  {[
                    "Anyone in the office can look up an order in seconds",
                    "Overdue alerts so nothing sits forgotten",
                    "Shared notes — everything in one designated spot",
                    "Every workstation stays in sync the moment a status changes",
                    "Staff enters orders immediately; you process them later",
                  ].map((item, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <CheckCircle className="h-4 w-4 text-otto-emerald mt-0.5 shrink-0" />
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
          className="py-20 bg-white dark:bg-gray-950"
          data-testid="section-product-preview"
        >
          <div className="max-w-5xl mx-auto px-6">
            <div className="text-center mb-10">
              <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-otto-ink dark:text-gray-100">
                One worklist your whole team shares
              </h2>
              <p className="mt-3 text-otto-ink-muted dark:text-gray-400 max-w-xl mx-auto">
                See every order, its status, who created it, and when it was last updated — from any computer in the office.
              </p>
            </div>
            <div className="rounded-xl border border-otto-hairline overflow-hidden shadow-otto-lg">
              <video
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                poster={worklistPreview}
                className="w-full"
                data-testid="video-app-preview"
              >
                <source src="/demo-video.mp4" type="video/mp4" />
                <img
                  src={worklistPreview}
                  alt="Otto's shared optical worklist showing job statuses, tray numbers, and notes across an optometry practice"
                  className="w-full"
                />
              </video>
            </div>
          </div>
        </section>

        {/* ── How It Works ───────────────────────────────────── */}
        <section className="py-20 bg-otto-paper dark:bg-gray-900/50 border-y border-otto-hairline" data-testid="section-how-it-works">
          <div className="max-w-5xl mx-auto px-6">
            <div className="text-center mb-12">
              <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-otto-ink dark:text-gray-100">Takes 10 minutes to set up. Saves hours immediately.</h2>
              <p className="mt-3 text-otto-ink-muted dark:text-gray-400 max-w-2xl mx-auto">
                No server. No IT department. No cloud setup. Three steps and you're running.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: Download,
                  step: "1",
                  title: "Install and setup.",
                  desc: "Install on your main computer first. We call this your Host computer. The one that's always on during business hours. Otto stores all your data locally on the Host, so no PHI leaves your office.",
                },
                {
                  icon: Wifi,
                  step: "2",
                  title: "Connect your other computers to your Host.",
                  desc: "Each device finds the Host on your network automatically. No need to get IT involved.",
                },
                {
                  icon: SlidersHorizontal,
                  step: "3",
                  title: "Customize to fit your office.",
                  desc: "A 5-minute setup wizard walks you through setting up your job types, what statuses to track, and rules that let Otto remind you when a job has been sitting at a step too long. You can track other information by adding custom columns, too.",
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="rounded-lg bg-white dark:bg-gray-900 border border-otto-hairline p-6 shadow-otto-sm"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-lg bg-[var(--otto-indigo-soft)] flex items-center justify-center">
                      <s.icon className="h-5 w-5 text-otto-indigo" />
                    </div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-otto-ink-muted">
                      Step {s.step}
                    </span>
                  </div>
                  <h3 className="font-semibold text-otto-ink dark:text-gray-100 mb-2 leading-snug">
                    {s.title}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                    {s.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Data Trust / HIPAA ─────────────────────────────── */}
        <section className="py-16 bg-white dark:bg-gray-950" data-testid="section-data-trust">
          <div className="max-w-4xl mx-auto px-6">
            <div className="rounded-lg border border-otto-emerald/30 bg-otto-emerald/5 p-8">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-otto-emerald/15 flex items-center justify-center shrink-0">
                  <Server className="h-5 w-5 text-otto-emerald" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-otto-ink dark:text-gray-100 mb-2">
                    Patient data stays on your network. HIPAA-conscious by design.
                  </h2>
                  <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                    Otto runs on your office computer. Patient names, tray numbers, prescriptions,
                    and order details never leave your local network — they're stored on your Host
                    machine and nowhere else.
                  </p>
                  <p className="mt-3 text-gray-700 dark:text-gray-300 leading-relaxed">
                    The only things Otto sends back to us are your subscription license check (once
                    a day) and anonymous product usage signals so we know which features matter to
                    optical teams. <strong className="text-otto-ink dark:text-gray-100">No patient information. No health data. No order content. Ever.</strong>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Features Grid ──────────────────────────────────── */}
        <section className="py-20 bg-otto-indigo dark:bg-otto-indigo-strong" data-testid="section-features">
          <div className="max-w-5xl mx-auto px-6">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-center text-white mb-3">
              Built for how optical teams actually work
            </h2>
            <p className="text-center text-indigo-100 mb-12 max-w-2xl mx-auto">
              Every feature was designed around the daily workflow of optometry offices.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  icon: ClipboardList,
                  title: "Real-time worklist",
                  desc: "Update an order's status once. Every workstation sees it instantly.",
                },
                {
                  icon: Bell,
                  title: "Overdue alerts",
                  desc: "Set rules per status — \"lab orders not back after 5 days, flag it.\" Nothing slips.",
                },
                {
                  icon: SlidersHorizontal,
                  title: "Customizable columns",
                  desc: "Add columns for supplier, frame description, tray number, or anything your office tracks.",
                },
                {
                  icon: Globe,
                  title: "Ship-to-patient tracking",
                  desc: "Direct-to-patient orders live in the same worklist as in-office pickups. No separate spreadsheet.",
                },
                {
                  icon: MessageSquare,
                  title: "Shared notes",
                  desc: "One designated place for order notes. Everyone sees the same history, with timestamps and authors.",
                },
                {
                  icon: Tablet,
                  title: "Tablet lab boards",
                  desc: "Mount a tablet on the lab counter for PIN login and big touch targets. Update status without walking back to a desk.",
                },
              ].map((f, i) => (
                <div
                  key={i}
                  className="rounded-lg bg-white/8 border border-white/15 p-6 hover:bg-white/12 transition-colors"
                >
                  <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center mb-4">
                    <f.icon className="h-5 w-5 text-white" />
                  </div>
                  <h3 className="font-semibold text-white mb-1.5">{f.title}</h3>
                  <p className="text-sm text-indigo-100 leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Testimonial ────────────────────────────────────── */}
        <section
          className="py-20 bg-otto-paper dark:bg-gray-900/50 border-y border-otto-hairline"
          data-testid="section-testimonials"
        >
          <div className="max-w-3xl mx-auto px-6">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-center mb-10 text-otto-ink dark:text-gray-100">
              Why Vibe Optometry switched to Otto
            </h2>
            <div className="rounded-lg bg-white dark:bg-gray-900 border border-otto-hairline p-8 shadow-otto-sm">
              <div className="flex gap-0.5 mb-4">
                {[...Array(5)].map((_, j) => (
                  <Star key={j} className="h-4 w-4 text-amber-400 fill-amber-400" />
                ))}
              </div>
              <p className="text-lg text-otto-ink dark:text-gray-100 leading-relaxed font-display font-medium">
                "The worst feeling in optical is a patient calling about an order that was
                never placed, or has been taking too long with no one looking into it. Otto
                really helps eliminate those."
              </p>
              <div className="mt-5 pt-5 border-t border-otto-hairline">
                <p className="text-sm font-semibold text-otto-ink dark:text-gray-100">Optical Manager</p>
                <p className="text-xs text-otto-ink-muted">Vibe Optometry · Austin, TX</p>
              </div>
            </div>
          </div>
        </section>

        {/* ── FAQ ────────────────────────────────────────────── */}
        <section className="py-20 bg-white dark:bg-gray-950" data-testid="section-faq">
          <div className="max-w-3xl mx-auto px-6">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-center mb-12 text-otto-ink dark:text-gray-100">
              Common questions
            </h2>
            <div className="divide-y divide-otto-hairline border-y border-otto-hairline">
              {FAQ_ITEMS.map((item, i) => (
                <div key={i} className="py-6">
                  <h3 className="font-semibold text-otto-ink dark:text-gray-100 mb-2 text-base">
                    {item.q}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Pricing ────────────────────────────────────────── */}
        <section className="py-20 bg-otto-paper dark:bg-gray-900/50 border-y border-otto-hairline" data-testid="section-pricing" id="pricing">
          <div className="max-w-2xl mx-auto px-6 text-center">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight mb-3 text-otto-ink dark:text-gray-100">
              Simple, transparent pricing
            </h2>
            <p className="text-otto-ink-muted dark:text-gray-400 mb-2">
              Pay only for the workstations you use. Every feature included.
            </p>
            <p className="text-sm text-otto-ink-muted mb-10">
              Pricing is per optical location.
            </p>

            <div className="rounded-xl border border-otto-hairline bg-white dark:bg-gray-900 p-8 shadow-otto text-center">
              <h3 className="font-semibold text-lg text-otto-ink dark:text-gray-100">Otto for your office</h3>
              <div className="mt-4 mb-2">
                <span className="font-display text-5xl font-semibold text-otto-ink dark:text-gray-100">$40</span>
                <span className="text-otto-ink-muted text-lg">/mo</span>
              </div>
              <p className="text-sm text-otto-ink-muted mb-6">includes Host + 1 Client workstation</p>

              <ul className="text-sm text-gray-700 dark:text-gray-300 space-y-3 text-left max-w-xs mx-auto mb-8">
                {[
                  "Additional workstations: $10/mo each",
                  "Tablet lab boards: $10/mo each",
                  "All features included",
                  "7-day free trial — no credit card required",
                  "Data stays on your local network",
                ].map((f, i) => (
                  <li key={i} className="flex items-center gap-2.5">
                    <CheckCircle className="h-4 w-4 text-otto-indigo shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>

              <Button
                size="lg"
                className="w-full bg-otto-indigo hover:bg-otto-indigo-strong text-white shadow-otto-sm"
                asChild
              >
                <Link href="/signup">
                  Start Free Trial
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {/* ── Final CTA ──────────────────────────────────────── */}
        <section className="bg-otto-indigo dark:bg-otto-indigo-strong py-20 text-center" data-testid="section-final-cta">
          <div className="max-w-3xl mx-auto px-6">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-white mb-4">
              See Otto running in your office this afternoon.
            </h2>
            <p className="text-indigo-100 mb-8 leading-relaxed max-w-xl mx-auto">
              Install on one computer, open it on the rest, and customize in 5 minutes.
              Try it free for 7 days — no credit card.
            </p>
            <Button
              size="lg"
              className="bg-white text-otto-indigo hover:bg-gray-50 px-10 font-semibold shadow-otto"
              asChild
            >
              <Link href="/signup">
                Start Your Free Trial
                <ArrowRight className="h-4 w-4 ml-2" />
              </Link>
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
