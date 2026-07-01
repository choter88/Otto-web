import { useEffect, type ReactNode } from "react";
import { useLocation, Link } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import BookDemoButton from "./demo/components/demo-book-demo-button";
import PortalHeader from "../components/portal-header";
import { usePortalAuth } from "../hooks/use-portal-auth";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Columns3,
  Database,
  FileSpreadsheet,
  FlaskConical,
  FolderInput,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Play,
  QrCode,
  ScanLine,
  Server,
  Settings2,
  ShieldCheck,
  Star,
  Stethoscope,
  Store,
  Tag,
  Users,
  Wifi,
  X,
} from "lucide-react";
import worklistPreview from "../../../../attached_assets/image_1760236403902.png";
import logoWithText from "../assets/logo-with-text.png";

/* ────────────────────────────────────────────────────────────
   Otto landing — "the optical ledger"
   A printed shop order-book, made digital. Paper + ink, hairline
   rules, Fraunces headlines, mono data annotations, a recurring
   lens-ring glyph. Light by default; dark supported.
   ──────────────────────────────────────────────────────────── */

/* Spectacles / lens-ring brand glyph: two rings + emerald bridge. */
function LensMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 66 28" className={className} fill="none" aria-hidden="true">
      <circle cx="14" cy="15" r="11" stroke="currentColor" strokeWidth="2.25" />
      <circle cx="52" cy="15" r="11" stroke="currentColor" strokeWidth="2.25" />
      <path
        d="M25.5 13.5c2.4-2.6 5.1-3.9 7.5-3.9s5.1 1.3 7.5 3.9"
        stroke="var(--otto-emerald)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* Decorative QR glyph — illustrative only (not a scannable code). */
function QrGlyph({ className = "" }: { className?: string }) {
  const modules = [
    [0, 4], [1, 1], [1, 2], [2, 4], [3, 0], [3, 2], [3, 3], [4, 1], [4, 4],
    [2, 1], [4, 3], [0, 3], [1, 4], [3, 4],
  ];
  return (
    <svg viewBox="0 0 33 33" className={className} aria-hidden="true">
      {/* three finder eyes */}
      {[[1, 1], [25, 1], [1, 25]].map(([x, y], i) => (
        <g key={i}>
          <rect x={x} y={y} width="7" height="7" rx="1.5" fill="currentColor" />
          <rect x={x + 2} y={y + 2} width="3" height="3" fill="var(--otto-paper, #f6f7f9)" />
        </g>
      ))}
      {/* data modules */}
      {modules.map(([r, c], i) => (
        <rect key={`m${i}`} x={11 + c * 2.6} y={11 + r * 2.6} width="2.1" height="2.1" fill="currentColor" />
      ))}
    </svg>
  );
}

/* Apple + Windows marks for the platform buttons. */
function AppleMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M16.36 12.78c-.02-2.1 1.71-3.1 1.79-3.15-0.97-1.43-2.49-1.62-3.03-1.64-1.29-0.13-2.52 0.76-3.18 0.76-0.65 0-1.66-0.74-2.73-0.72-1.41.02-2.71.82-3.43 2.08-1.46 2.54-0.37 6.3 1.05 8.36.69 1 1.51 2.13 2.59 2.09 1.04-0.04 1.43-0.67 2.69-0.67 1.25 0 1.61.67 2.71.65 1.12-.02 1.83-1.02 2.51-2.03.79-1.16 1.12-2.29 1.13-2.35-0.02-.01-2.17-.83-2.19-3.29zM14.3 6.25c.57-.69.96-1.65.85-2.61-0.82.03-1.82.55-2.41 1.24-.53.61-.99 1.59-.87 2.53.91.07 1.85-.46 2.43-1.16z" />
    </svg>
  );
}
function WindowsMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M3 5.1 10.4 4v7.3H3V5.1zm0 13.8 7.4 1.1v-7.2H3v6.1zM11.3 4 21 2.6v8.7h-9.7V4zm0 16 9.7 1.4v-8.6h-9.7V20z" />
    </svg>
  );
}

/* Scroll-reveal wrapper. Honors prefers-reduced-motion. */
function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/* Ledger-style section eyebrow: 0X · hairline · LABEL. */
function SectionLabel({ n, children }: { n: string; children: ReactNode }) {
  return (
    <div className="inline-flex items-center gap-3">
      <span className="font-mono text-xs font-medium tabular-nums text-otto-indigo">{n}</span>
      <span className="h-px w-7 bg-otto-indigo/40" />
      <span className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-otto-ink-muted">
        {children}
      </span>
    </div>
  );
}

const FAQ_ITEMS = [
  {
    q: "Do I need IT or a server to set this up?",
    a: "No, but Otto works fine if you have either. Out of the box, Otto installs like any desktop app and runs on a regular office computer — no server, no IT call. If you do have IT, they can deploy or back it up however they prefer.",
  },
  {
    q: "Where does our patient data live?",
    a: "Entirely on your office computer. PHI — patient names, tray numbers, prescriptions, order details — never leaves your local network. Otto sends a daily license check and anonymous product usage signals, and nothing else. No patient information, no health data, no order content. Ever.",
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
    q: "Can I import our existing orders from a spreadsheet?",
    a: "Yes. Otto supports CSV import during setup or any time after, so you can migrate off Excel or an old system without re-keying everything.",
  },
  {
    q: "Which platforms does Otto run on?",
    a: "Desktop apps for macOS (Apple Silicon and Intel) and Windows. Both are code-signed — macOS is Apple-notarized — and they auto-update.",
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
    if (!isLoading && user) setLocation("/dashboard");
  }, [isLoading, user, setLocation]);

  if (!isLoading && user) return null;

  return (
    <div className="min-h-screen bg-white text-otto-ink dark:bg-gray-950 dark:text-gray-100">
      <PortalHeader />

      <main>
        {/* ── Hero ─────────────────────────────────────────────── */}
        <section
          className="relative overflow-hidden border-b border-otto-hairline bg-otto-paper dark:bg-gray-950"
          data-testid="section-hero"
        >
          {/* paper dot-grid texture */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.6] dark:opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, rgba(28,38,60,0.07) 1px, transparent 0)",
              backgroundSize: "23px 23px",
            }}
            aria-hidden="true"
          />
          {/* soft indigo wash from the top */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-[var(--otto-indigo-soft)] to-transparent dark:from-indigo-950/40"
            aria-hidden="true"
          />

          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-16 pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-24 lg:pt-20">
            {/* Copy */}
            <Reveal>
              <SectionLabel n="—">For optical shops &amp; labs</SectionLabel>
              <h1 className="mt-6 font-display text-[2.6rem] font-semibold leading-[1.04] tracking-tight text-otto-ink dark:text-gray-50 sm:text-5xl lg:text-[3.4rem]">
                Never lose track of an
                <span className="relative whitespace-nowrap">
                  {" "}optical order
                  <svg
                    className="absolute -bottom-1 left-0 w-full text-otto-emerald"
                    viewBox="0 0 200 8"
                    fill="none"
                    aria-hidden="true"
                    preserveAspectRatio="none"
                  >
                    <path d="M1 5.5C40 2 160 1.5 199 4.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </span>{" "}
                again.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-otto-ink-muted dark:text-gray-400">
                Otto replaces the whiteboards, tray notes, spreadsheets, and lab texts with
                one live worklist your whole office shares — from intake to ready-for-pickup.
                It runs locally, on your office network.
              </p>

              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Button
                  size="lg"
                  className="bg-otto-indigo px-8 text-white shadow-otto-sm transition-colors hover:bg-otto-indigo-strong"
                  asChild
                  data-testid="button-hero-get-started"
                >
                  <Link href="/signup">
                    Start free trial
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-otto-hairline bg-white/70 px-8 text-otto-ink backdrop-blur transition-colors hover:bg-white dark:bg-white/5 dark:text-gray-100 dark:hover:bg-white/10"
                  asChild
                  data-testid="button-hero-try-demo"
                >
                  <Link href="/demo">
                    <Play className="mr-2 h-4 w-4 text-otto-indigo" />
                    Try the live demo
                  </Link>
                </Button>
                <BookDemoButton
                  size="lg"
                  variant="outline"
                  label="Book a live demo"
                  className="border-otto-hairline bg-white/70 px-8 text-otto-ink backdrop-blur transition-colors hover:bg-white dark:bg-white/5 dark:text-gray-100 dark:hover:bg-white/10"
                />
              </div>

              <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 font-mono text-[12px] text-otto-ink-muted">
                {["7-day free trial", "No credit card", "Data stays in your office"].map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-otto-emerald" />
                    {t}
                  </li>
                ))}
              </ul>
            </Reveal>

            {/* Product visual: worklist framed as a paper document */}
            <Reveal delay={0.12} className="relative">
              <div className="relative">
                {/* floating annotation chips */}
                <div className="absolute -left-3 -top-3 z-20 hidden rounded-md border border-otto-hairline bg-white px-3 py-1.5 font-mono text-[11px] text-otto-ink shadow-otto md:block dark:bg-gray-900 dark:text-gray-100">
                  <span className="text-otto-emerald">●</span> Live on every station
                </div>
                <div className="absolute -bottom-3 -right-3 z-20 hidden rounded-md border border-otto-hairline bg-white px-3 py-1.5 font-mono text-[11px] text-otto-ink shadow-otto md:block dark:bg-gray-900 dark:text-gray-100">
                  Overdue <span className="text-red-600">flagged</span> automatically
                </div>

                <div className="overflow-hidden rounded-xl border border-otto-hairline bg-white shadow-otto-lg dark:bg-gray-900">
                  {/* window chrome */}
                  <div className="flex items-center gap-2 border-b border-otto-hairline bg-otto-paper px-4 py-2.5 dark:bg-gray-900/80">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#e0644f]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#e6b03a]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-otto-emerald" />
                    <span className="ml-2 font-mono text-[11px] text-otto-ink-muted">otto — worklist</span>
                  </div>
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
            </Reveal>
          </div>
        </section>

        {/* ── 01 · The problem → the shift ─────────────────────── */}
        <section className="border-b border-otto-hairline bg-white py-20 dark:bg-gray-950" data-testid="section-before-after">
          <div className="mx-auto max-w-5xl px-6">
            <Reveal className="mx-auto max-w-2xl text-center">
              <div className="flex justify-center">
                <SectionLabel n="01">The problem</SectionLabel>
              </div>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-otto-ink dark:text-gray-50 md:text-4xl">
                Right now, your orders live in five places at once.
              </h2>
              <p className="mt-4 text-otto-ink-muted dark:text-gray-400">
                Spreadsheets, paper lists, a whiteboard, texts to the lab, and whatever's in
                someone's head. Things slip, context gets lost, and patients call to ask.
              </p>
            </Reveal>

            <div className="mt-12 grid gap-6 md:grid-cols-2">
              <Reveal>
                <div className="h-full rounded-xl border border-otto-hairline bg-otto-paper p-7 shadow-otto-sm dark:bg-gray-900/60">
                  <div className="mb-5 inline-flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-red-500/10">
                      <X className="h-4 w-4 text-red-500" />
                    </span>
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-red-600 dark:text-red-400">
                      Before Otto
                    </span>
                  </div>
                  <ul className="space-y-3.5 text-sm text-otto-ink-muted dark:text-gray-300">
                    {[
                      "Staff crowding the lab to read tray notes",
                      "Patients on hold while you call the lab for an ETA",
                      "Spreadsheets half the team can't open",
                      "Orders sitting too long with nobody watching",
                      "Notes scattered across people and devices",
                    ].map((item, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <X className="mt-0.5 h-4 w-4 shrink-0 text-red-500/70" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>

              <Reveal delay={0.1}>
                <div className="h-full rounded-xl border border-otto-emerald/30 bg-white p-7 shadow-otto dark:bg-gray-900">
                  <div className="mb-5 inline-flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-otto-emerald/10">
                      <CheckCircle2 className="h-4 w-4 text-otto-emerald" />
                    </span>
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-otto-emerald">
                      With Otto
                    </span>
                  </div>
                  <ul className="space-y-3.5 text-sm text-otto-ink dark:text-gray-200">
                    {[
                      "Anyone looks up any order in seconds",
                      "Patients check status themselves — no call",
                      "One live worklist every station shares",
                      "Overdue jobs flag themselves before anyone asks",
                      "Shared notes with a full, timestamped history",
                    ].map((item, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-otto-emerald" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ── 02 · See every job in one place ──────────────────── */}
        <FeatureRow
          n="02"
          label="One worklist"
          title="See every job in one place."
          body="Replace the whiteboard and the spreadsheet with a live, searchable worklist — every active job, its status, who touched it last, and when. Open it from any computer in the office and you're looking at the same truth."
          points={[
            { icon: LayoutDashboard, text: "A personal “Today” dashboard of exactly what needs you now" },
            { icon: Bell, text: "Color-coded overdue triage — see what's late before a patient does" },
            { icon: Star, text: "Star, flag, and annotate jobs; restore anything from the archive" },
          ]}
          media={
            <BrowserMock label="otto — worklist">
              <WorklistMock />
            </BrowserMock>
          }
        />

        {/* ── 03 · Patient tracking spotlight (phone) ──────────── */}
        <section className="relative overflow-hidden border-y border-otto-hairline bg-otto-paper py-20 dark:bg-gray-900/50" data-testid="section-tracking">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-[0.9fr_1.1fr]">
            <Reveal className="order-2 lg:order-1 flex justify-center">
              <PhoneTracking />
            </Reveal>
            <Reveal delay={0.1} className="order-1 lg:order-2">
              <SectionLabel n="03">Patient tracking links</SectionLabel>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-otto-ink dark:text-gray-50 md:text-4xl">
                Stop the “is it ready?” calls.
              </h2>
              <p className="mt-4 max-w-xl text-otto-ink-muted dark:text-gray-400">
                Every job can generate a public tracking link and a printable QR code.
                Patients check their own status — no app, no login, and nothing that
                identifies the patient or even which office it came from. You decide which
                stages they see.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  { icon: QrCode, text: "Printable / SMS-able QR code on every job" },
                  { icon: ShieldCheck, text: "No login, no PHI — safe to hand to anyone" },
                  { icon: MessageSquare, text: "Optional templated SMS at each status milestone" },
                ].map((p, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm text-otto-ink dark:text-gray-200">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-otto-indigo/10">
                      <p.icon className="h-3.5 w-3.5 text-otto-indigo" />
                    </span>
                    {p.text}
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </section>

        {/* ── 04 · Automate the busywork ───────────────────────── */}
        <FeatureRow
          n="04"
          label="Lab automation"
          title="Chase the lab automatically."
          body="Drop a lab's order-sheet PDF into a watched folder and Otto reads it — OCR plus AI — and creates the job for you, fields filled in. The parser learns from your corrections, so it gets sharper on your labs over time."
          reverse
          points={[
            { icon: FolderInput, text: "Watched-folder intake: PDF in, job row out" },
            { icon: Bell, text: "Overdue rules flag anything stuck too long in a status" },
            { icon: BarChart3, text: "Turnaround analytics by status, job type, and lab" },
          ]}
          media={
            <BrowserMock label="otto — order intake">
              <LabAutomationMock />
            </BrowserMock>
          }
        />

        {/* ── Everything else grid ─────────────────────────────── */}
        <section className="border-y border-otto-hairline bg-white py-20 dark:bg-gray-950" data-testid="section-features">
          <div className="mx-auto max-w-6xl px-6">
            <Reveal className="mx-auto max-w-2xl text-center">
              <div className="flex justify-center">
                <SectionLabel n="05">Made to fit your shop</SectionLabel>
              </div>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-otto-ink dark:text-gray-50 md:text-4xl">
                Bend Otto around how your office already works.
              </h2>
              <p className="mt-4 text-otto-ink-muted dark:text-gray-400">
                Not the other way around. Custom everything, on every station, with the
                team controls and backups a busy practice needs.
              </p>
            </Reveal>

            <div className="mt-12 grid gap-px overflow-hidden rounded-xl border border-otto-hairline bg-otto-hairline sm:grid-cols-2 lg:grid-cols-3">
              {[
                { icon: Settings2, title: "Custom statuses & job types", desc: "Name the stages and job types your shop actually uses — rush, warranty, redo, whatever fits." },
                { icon: Columns3, title: "Custom columns", desc: "Track supplier, frame, lens, tray, or any field your office cares about." },
                { icon: Tag, title: "Name or tray-number mode", desc: "Identify jobs by patient name (retail) or tray number (lab). Your call." },
                { icon: FileSpreadsheet, title: "CSV / EHR import", desc: "Migrate off spreadsheets or an old system during a guided setup wizard." },
                { icon: Users, title: "Roles & permissions", desc: "Owner, manager, staff, and view-only — plus invite codes for new devices." },
                { icon: Wifi, title: "Real-time multi-station sync", desc: "Every workstation updates the moment a status changes. No refresh." },
                { icon: Database, title: "Automatic backup & restore", desc: "Survive a hardware swap without losing a single job." },
                { icon: BarChart3, title: "Turnaround analytics", desc: "Volume and timing by status, type, and lab — see where jobs stall." },
                { icon: MessageSquare, title: "Shared notes & history", desc: "One place for order notes, with full status history per job." },
              ].map((f, i) => (
                <Reveal key={i} delay={(i % 3) * 0.05}>
                  <div className="group h-full bg-white p-6 transition-colors hover:bg-otto-paper dark:bg-gray-950 dark:hover:bg-gray-900">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-otto-indigo/10 text-otto-indigo transition-colors group-hover:bg-otto-indigo group-hover:text-white">
                      <f.icon className="h-[18px] w-[18px]" />
                    </span>
                    <h3 className="mt-4 font-semibold text-otto-ink dark:text-gray-100">{f.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-otto-ink-muted dark:text-gray-400">{f.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── 06 · Trust & security band (navy) ────────────────── */}
        <section
          className="relative overflow-hidden bg-otto-navy py-20 text-white"
          data-testid="section-data-trust"
          style={{ backgroundColor: "var(--otto-navy)" }}
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.12]"
            style={{
              backgroundImage: "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
              backgroundSize: "26px 26px",
            }}
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-5xl px-6">
            <Reveal className="max-w-2xl">
              <div className="inline-flex items-center gap-3">
                <span className="font-mono text-xs font-medium text-otto-emerald">06</span>
                <span className="h-px w-7 bg-white/30" />
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-white/60">
                  Trust &amp; security
                </span>
              </div>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight md:text-4xl">
                Your patient data never leaves the office.
              </h2>
              <p className="mt-4 text-white/70">
                Otto isn't a cloud SaaS holding your patient records. Everything runs on your
                local network. The only thing that touches the internet is a lightweight
                licensing check-in — <strong className="font-semibold text-white">no PHI, no order content, ever.</strong>
              </p>
            </Reveal>

            <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { icon: Server, title: "PHI stays local", desc: "Patient data lives on your Host machine and nowhere else." },
                { icon: Wifi, title: "LAN-only by default", desc: "Private-network enforcement with pinned TLS between stations." },
                { icon: ShieldCheck, title: "Audit-logged", desc: "PHI access is logged; PHI is scrubbed from error reporting." },
                { icon: Lock, title: "Encrypted offline queue", desc: "Strong password / PIN hashing; works read-only when disconnected." },
                { icon: CheckCircle2, title: "Signed & notarized", desc: "Code-signed on Windows; Apple-notarized on macOS." },
                { icon: Clock, title: "Auto-updates", desc: "Security and feature updates roll out without an IT visit." },
              ].map((b, i) => (
                <Reveal key={i} delay={(i % 3) * 0.05}>
                  <div className="flex h-full gap-3.5 bg-otto-navy p-6" style={{ backgroundColor: "var(--otto-navy)" }}>
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-otto-emerald/15 text-otto-emerald">
                      <b.icon className="h-[18px] w-[18px]" />
                    </span>
                    <div>
                      <h3 className="font-semibold text-white">{b.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-white/60">{b.desc}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── 07 · How it works ────────────────────────────────── */}
        <section className="border-b border-otto-hairline bg-white py-20 dark:bg-gray-950" data-testid="section-how-it-works" id="how-it-works">
          <div className="mx-auto max-w-5xl px-6">
            <Reveal className="mx-auto max-w-2xl text-center">
              <div className="flex justify-center">
                <SectionLabel n="07">How it works</SectionLabel>
              </div>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-otto-ink dark:text-gray-50 md:text-4xl">
                Ten minutes to set up. Saves hours the same day.
              </h2>
              <p className="mt-4 text-otto-ink-muted dark:text-gray-400">
                No server, no IT department, no cloud account. Three steps and you're running.
              </p>
            </Reveal>

            <div className="relative mt-12 grid gap-6 md:grid-cols-3">
              {[
                {
                  step: "1",
                  title: "Install on your main computer",
                  desc: "This becomes your Host — the always-on machine that holds all your data, locally. No PHI leaves the office.",
                },
                {
                  step: "2",
                  title: "Connect your other stations",
                  desc: "Each device finds the Host on your network automatically and syncs in real time. No IT call required.",
                },
                {
                  step: "3",
                  title: "Customize and start tracking",
                  desc: "A 5-minute wizard sets up your job types, statuses, overdue rules, and columns. Then you're live.",
                },
              ].map((s, i) => (
                <Reveal key={s.step} delay={i * 0.08}>
                  <div className="relative h-full rounded-xl border border-otto-hairline bg-otto-paper p-7 shadow-otto-sm dark:bg-gray-900/60">
                    <span className="font-display text-5xl font-semibold text-otto-indigo/25">{s.step}</span>
                    <h3 className="mt-3 font-semibold text-otto-ink dark:text-gray-100">{s.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-otto-ink-muted dark:text-gray-400">{s.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            <Reveal className="mt-6 flex items-center justify-center gap-2 font-mono text-xs text-otto-ink-muted">
              <Server className="h-3.5 w-3.5 text-otto-emerald" />
              Local-first — your data stays on the Host, on your network.
            </Reveal>
          </div>
        </section>

        {/* ── 08 · Who it's for ────────────────────────────────── */}
        <section className="border-b border-otto-hairline bg-otto-paper py-20 dark:bg-gray-900/50" data-testid="section-personas">
          <div className="mx-auto max-w-6xl px-6">
            <Reveal className="mx-auto max-w-2xl text-center">
              <div className="flex justify-center">
                <SectionLabel n="08">Who it's for</SectionLabel>
              </div>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-otto-ink dark:text-gray-50 md:text-4xl">
                Built for the people who feel the chaos.
              </h2>
            </Reveal>
            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: Store, title: "Single optical shop", desc: "One office, one source of truth — finally off the whiteboard." },
                { icon: Building2, title: "Multi-location practice", desc: "Each location runs its own Host and its own jobs, independently." },
                { icon: FlaskConical, title: "Optical labs", desc: "Track by tray number with big-touch lab boards on every bench." },
                { icon: Stethoscope, title: "Optometry offices", desc: "Keep the front desk and the lab in sync without walking back and forth." },
              ].map((p, i) => (
                <Reveal key={i} delay={i * 0.06}>
                  <div className="h-full rounded-xl border border-otto-hairline bg-white p-6 shadow-otto-sm dark:bg-gray-900">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-otto-indigo/10 text-otto-indigo">
                      <p.icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 font-semibold text-otto-ink dark:text-gray-100">{p.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-otto-ink-muted dark:text-gray-400">{p.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── Testimonial ──────────────────────────────────────── */}
        {/* TODO: replace / add more reviews as they come in. */}
        <section className="border-b border-otto-hairline bg-white py-20 dark:bg-gray-950" data-testid="section-testimonials">
          <div className="mx-auto max-w-3xl px-6 text-center">
            <Reveal>
              <LensMark className="mx-auto h-8 w-auto text-otto-indigo" />
              <blockquote className="mt-6 font-display text-2xl font-medium leading-snug text-otto-ink dark:text-gray-50 md:text-[1.75rem]">
                “The worst feeling in optical is a patient calling about an order that was
                never placed, or that's been sitting too long with no one looking into it.
                Otto really helps eliminate those.”
              </blockquote>
              <div className="mt-6 flex items-center justify-center gap-1">
                {[...Array(5)].map((_, j) => (
                  <Star key={j} className="h-4 w-4 fill-[#e6b03a] text-[#e6b03a]" />
                ))}
              </div>
              <p className="mt-4 font-mono text-xs uppercase tracking-wider text-otto-ink-muted">
                Optical Manager · Vibe Optometry, Austin TX
              </p>
            </Reveal>
          </div>
        </section>

        {/* ── 09 · Pricing ─────────────────────────────────────── */}
        <section className="border-b border-otto-hairline bg-otto-paper py-20 dark:bg-gray-900/50" data-testid="section-pricing" id="pricing">
          <div className="mx-auto max-w-2xl px-6 text-center">
            <Reveal>
              <div className="flex justify-center">
                <SectionLabel n="09">Pricing</SectionLabel>
              </div>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-otto-ink dark:text-gray-50 md:text-4xl">
                Simple, per-location pricing.
              </h2>
              <p className="mt-3 text-otto-ink-muted dark:text-gray-400">
                Pay for the workstations you use. Every feature included, on every plan.
              </p>
            </Reveal>

            <Reveal delay={0.1}>
              <div className="mt-10 rounded-2xl border border-otto-hairline bg-white p-8 text-center shadow-otto dark:bg-gray-900">
                <h3 className="font-semibold text-otto-ink dark:text-gray-100">Otto for your office</h3>
                <div className="mt-4">
                  <span className="font-display text-6xl font-semibold tabular-nums text-otto-ink dark:text-gray-50">$40</span>
                  <span className="font-mono text-lg text-otto-ink-muted">/mo</span>
                </div>
                <p className="mt-1 font-mono text-xs text-otto-ink-muted">Host + 1 client workstation</p>

                <ul className="mx-auto mb-8 mt-7 max-w-xs space-y-3 text-left text-sm text-otto-ink dark:text-gray-200">
                  {[
                    "Additional workstations — $10/mo each",
                    "Tablet lab boards — $10/mo each",
                    "Every feature included, no tiers",
                    "7-day free trial, no credit card",
                    "Your data stays on your local network",
                  ].map((f, i) => (
                    <li key={i} className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 shrink-0 text-otto-emerald" />
                      {f}
                    </li>
                  ))}
                </ul>

                <Button
                  size="lg"
                  className="w-full bg-otto-indigo text-white shadow-otto-sm hover:bg-otto-indigo-strong"
                  asChild
                  data-testid="button-pricing-trial"
                >
                  <Link href="/signup">
                    Start free trial
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── FAQ ──────────────────────────────────────────────── */}
        <section className="border-b border-otto-hairline bg-white py-20 dark:bg-gray-950" data-testid="section-faq">
          <div className="mx-auto max-w-3xl px-6">
            <Reveal className="text-center">
              <div className="flex justify-center">
                <SectionLabel n="10">Questions</SectionLabel>
              </div>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-otto-ink dark:text-gray-50 md:text-4xl">
                Common questions
              </h2>
            </Reveal>
            <Reveal delay={0.08} className="mt-10">
              <Accordion type="single" collapsible className="border-y border-otto-hairline">
                {FAQ_ITEMS.map((item, i) => (
                  <AccordionItem key={i} value={`faq-${i}`} className="border-otto-hairline">
                    <AccordionTrigger className="py-5 text-left font-semibold text-otto-ink hover:no-underline dark:text-gray-100">
                      {item.q}
                    </AccordionTrigger>
                    <AccordionContent className="text-sm leading-relaxed text-otto-ink-muted dark:text-gray-400">
                      {item.a}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Reveal>
          </div>
        </section>

        {/* ── Final CTA ────────────────────────────────────────── */}
        <section
          className="relative overflow-hidden bg-otto-indigo py-20 text-center text-white"
          style={{ backgroundColor: "var(--otto-indigo)" }}
          data-testid="section-final-cta"
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage: "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
              backgroundSize: "26px 26px",
            }}
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-3xl px-6">
            <Reveal>
              <LensMark className="mx-auto h-9 w-auto text-white" />
              <h2 className="mt-6 font-display text-3xl font-semibold tracking-tight md:text-4xl">
                See Otto running in your office this afternoon.
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-white/80">
                Install on one computer, open it on the rest, customize in five minutes.
                Free for 7 days — no credit card, no risk.
              </p>
              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button
                  size="lg"
                  className="bg-white px-10 font-semibold text-otto-indigo shadow-otto hover:bg-white/90"
                  asChild
                  data-testid="button-final-trial"
                >
                  <Link href="/signup">
                    Start free trial
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/40 bg-transparent px-8 text-white hover:bg-white/10 hover:text-white"
                  asChild
                  data-testid="button-final-demo"
                >
                  <Link href="/demo">
                    <Play className="mr-2 h-4 w-4" />
                    Try the live demo
                  </Link>
                </Button>
                <BookDemoButton
                  size="lg"
                  variant="outline"
                  label="Book a live demo"
                  className="border-white/40 bg-transparent px-8 text-white hover:bg-white/10 hover:text-white"
                />
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── Footer ───────────────────────────────────────────── */}
        <footer className="bg-otto-paper py-14 dark:bg-gray-950" data-testid="section-footer">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
              <div className="max-w-xs">
                <img src={logoWithText} alt="Otto Job Tracker" className="h-9 w-auto object-contain" />
                <p className="mt-4 text-sm leading-relaxed text-otto-ink-muted">
                  Optical order tracking that runs on your office network — from intake to
                  ready-for-pickup. Your patient data stays with you.
                </p>
              </div>

              {/* Platform downloads — TODO: wire to direct installer URLs. */}
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-otto-ink-muted">Download the app</p>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <Button variant="outline" className="border-otto-hairline bg-white text-otto-ink dark:bg-gray-900 dark:text-gray-100" asChild>
                    <Link href="/get-desktop">
                      <AppleMark className="mr-2 h-4 w-4" />
                      macOS
                    </Link>
                  </Button>
                  <Button variant="outline" className="border-otto-hairline bg-white text-otto-ink dark:bg-gray-900 dark:text-gray-100" asChild>
                    <Link href="/get-desktop">
                      <WindowsMark className="mr-2 h-4 w-4" />
                      Windows
                    </Link>
                  </Button>
                </div>
                <nav className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-otto-ink-muted">
                  <a href="#pricing" className="hover:text-otto-ink dark:hover:text-gray-200">Pricing</a>
                  <a href="#how-it-works" className="hover:text-otto-ink dark:hover:text-gray-200">How it works</a>
                  <Link href="/demo" className="hover:text-otto-ink dark:hover:text-gray-200">Live demo</Link>
                  <Link href="/login" className="hover:text-otto-ink dark:hover:text-gray-200">Sign in</Link>
                </nav>
              </div>
            </div>

            <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-otto-hairline pt-6 sm:flex-row">
              <p className="font-mono text-xs text-otto-ink-muted">© {new Date().getFullYear()} Otto Job Tracker</p>
              <p className="inline-flex items-center gap-1.5 font-mono text-xs text-otto-ink-muted">
                <Server className="h-3.5 w-3.5 text-otto-emerald" />
                Patient data stays on your network.
              </p>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────
   Editorial feature row: copy on one side, media on the other.
   ──────────────────────────────────────────────────────────── */
function FeatureRow({
  n,
  label,
  title,
  body,
  points,
  media,
  reverse = false,
}: {
  n: string;
  label: string;
  title: string;
  body: string;
  points: { icon: typeof Check; text: string }[];
  media: ReactNode;
  reverse?: boolean;
}) {
  return (
    <section className="border-b border-otto-hairline bg-white py-20 dark:bg-gray-950">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-2 lg:gap-16">
        <Reveal className={reverse ? "lg:order-2" : ""}>
          <SectionLabel n={n}>{label}</SectionLabel>
          <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-otto-ink dark:text-gray-50 md:text-4xl">
            {title}
          </h2>
          <p className="mt-4 max-w-xl text-otto-ink-muted dark:text-gray-400">{body}</p>
          <ul className="mt-6 space-y-3.5">
            {points.map((p, i) => (
              <li key={i} className="flex items-start gap-3 text-sm text-otto-ink dark:text-gray-200">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-otto-emerald/10">
                  <p.icon className="h-3.5 w-3.5 text-otto-emerald" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={0.1} className={reverse ? "lg:order-1" : ""}>
          {media}
        </Reveal>
      </div>
    </section>
  );
}

/* App-window frame for illustrative mocks. */
function BrowserMock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-otto-hairline bg-white shadow-otto-lg dark:bg-gray-900">
      <div className="flex items-center gap-2 border-b border-otto-hairline bg-otto-paper px-4 py-2.5 dark:bg-gray-900/80">
        <span className="h-2.5 w-2.5 rounded-full bg-[#e0644f]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#e6b03a]" />
        <span className="h-2.5 w-2.5 rounded-full bg-otto-emerald" />
        <span className="ml-2 font-mono text-[11px] text-otto-ink-muted">{label}</span>
      </div>
      {children}
    </div>
  );
}

/* Illustrative worklist (CSS mock — TODO: swap for a real screenshot). */
function WorklistMock() {
  const rows = [
    { id: "A-2207", who: "Tray 4821", type: "Rush", status: "In the lab", tone: "indigo", days: "2d" },
    { id: "A-2206", who: "Tray 4820", type: "Standard", status: "Ready", tone: "emerald", days: "—" },
    { id: "A-2204", who: "Tray 4815", type: "Warranty", status: "Overdue", tone: "danger", days: "7d" },
    { id: "A-2201", who: "Tray 4809", type: "Standard", status: "At lab", tone: "indigo", days: "3d" },
    { id: "A-2198", who: "Tray 4802", type: "Rush", status: "Ready", tone: "emerald", days: "—" },
  ];
  const tone: Record<string, string> = {
    indigo: "bg-otto-indigo/10 text-otto-indigo",
    emerald: "bg-otto-emerald/10 text-otto-emerald",
    danger: "bg-red-500/10 text-red-600",
  };
  return (
    <div className="p-4 text-otto-ink dark:text-gray-100">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-mono text-[11px] text-otto-ink-muted">Active jobs · 24</span>
        <span className="rounded-md bg-otto-paper px-2 py-0.5 font-mono text-[10px] text-otto-ink-muted dark:bg-gray-800">Search…</span>
      </div>
      <div className="overflow-hidden rounded-lg border border-otto-hairline">
        <div className="grid grid-cols-[1fr_1fr_0.8fr_1fr_0.5fr] gap-2 border-b border-otto-hairline bg-otto-paper px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-otto-ink-muted dark:bg-gray-900/80">
          <span>Job</span><span>Ref</span><span>Type</span><span>Status</span><span>Age</span>
        </div>
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-[1fr_1fr_0.8fr_1fr_0.5fr] items-center gap-2 border-b border-otto-hairline px-3 py-2.5 text-xs last:border-0">
            <span className="font-mono font-medium">{r.id}</span>
            <span className="font-mono text-otto-ink-muted">{r.who}</span>
            <span className="text-otto-ink-muted">{r.type}</span>
            <span><span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tone[r.tone]}`}>{r.status}</span></span>
            <span className="font-mono tabular-nums text-otto-ink-muted">{r.days}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Illustrative lab-automation flow (CSS mock). */
function LabAutomationMock() {
  return (
    <div className="p-5 text-otto-ink dark:text-gray-100">
      <div className="flex items-center gap-3 rounded-lg border border-dashed border-otto-indigo/40 bg-otto-indigo/5 p-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-white text-otto-indigo shadow-otto-sm dark:bg-gray-800">
          <FolderInput className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-mono text-xs">labcorp_order_4821.pdf</p>
          <p className="font-mono text-[10px] text-otto-ink-muted">dropped in /watched</p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-otto-indigo/10 px-2 py-0.5 font-mono text-[10px] text-otto-indigo">
          <ScanLine className="h-3 w-3" /> reading
        </span>
      </div>

      <div className="my-3 flex justify-center">
        <span className="font-mono text-lg text-otto-ink-muted">↓</span>
      </div>

      <div className="rounded-lg border border-otto-emerald/30 bg-otto-emerald/5 p-3">
        <div className="mb-2 inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-wider text-otto-emerald">
          <CheckCircle2 className="h-3.5 w-3.5" /> Job created
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-[11px]">
          {[
            ["Job", "A-2207"], ["Tray", "4821"],
            ["Type", "Rush"], ["Lab", "LabCorp Optical"],
            ["Status", "At lab"], ["Due", "Apr 18"],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-otto-hairline pb-1">
              <span className="text-otto-ink-muted">{k}</span>
              <span className="font-medium text-otto-ink dark:text-gray-100">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Phone mock: the public patient tracking page (no login, no PHI). */
function PhoneTracking() {
  const stages = [
    { label: "Order received", done: true },
    { label: "In the lab", done: true },
    { label: "Quality check", done: false, current: true },
    { label: "Ready for pickup", done: false },
  ];
  return (
    <div className="relative w-[270px]">
      {/* QR tag, tucked behind the phone */}
      <div className="absolute -left-8 top-10 z-0 hidden rotate-[-6deg] rounded-lg border border-otto-hairline bg-white p-2.5 shadow-otto sm:block dark:bg-gray-900">
        <QrGlyph className="h-16 w-16 text-otto-ink dark:text-gray-100" />
        <p className="mt-1 text-center font-mono text-[8px] text-otto-ink-muted">SCAN TO TRACK</p>
      </div>

      <div className="relative z-10 overflow-hidden rounded-[2.2rem] border-[6px] border-otto-ink bg-white shadow-otto-lg dark:border-gray-700 dark:bg-gray-900">
        {/* notch */}
        <div className="flex justify-center bg-otto-ink py-1.5 dark:bg-gray-700">
          <span className="h-1.5 w-16 rounded-full bg-white/30" />
        </div>
        <div className="p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-otto-ink-muted">Order status</p>
          <p className="mt-1 font-display text-xl font-semibold text-otto-ink dark:text-gray-50">Your order is being made</p>
          <p className="mt-1 font-mono text-xs text-otto-ink-muted">Ref #A-2207 · Est. ready Apr 18</p>

          <ol className="mt-6 space-y-0">
            {stages.map((s, i) => (
              <li key={i} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full ${
                      s.done
                        ? "bg-otto-emerald text-white"
                        : s.current
                        ? "border-2 border-otto-indigo bg-white dark:bg-gray-900"
                        : "border-2 border-otto-hairline bg-white dark:bg-gray-900"
                    }`}
                  >
                    {s.done && <Check className="h-3 w-3" />}
                    {s.current && <span className="h-2 w-2 rounded-full bg-otto-indigo" />}
                  </span>
                  {i < stages.length - 1 && (
                    <span className={`h-7 w-0.5 ${s.done ? "bg-otto-emerald" : "bg-otto-hairline"}`} />
                  )}
                </div>
                <span
                  className={`pb-3 text-sm ${
                    s.current
                      ? "font-semibold text-otto-indigo"
                      : s.done
                      ? "text-otto-ink dark:text-gray-200"
                      : "text-otto-ink-muted"
                  }`}
                >
                  {s.label}
                </span>
              </li>
            ))}
          </ol>

          <div className="mt-4 flex items-center gap-1.5 rounded-md bg-otto-paper px-3 py-2 font-mono text-[10px] text-otto-ink-muted dark:bg-gray-800">
            <Lock className="h-3 w-3 text-otto-emerald" />
            No login · no patient details shown
          </div>
        </div>
      </div>
    </div>
  );
}
