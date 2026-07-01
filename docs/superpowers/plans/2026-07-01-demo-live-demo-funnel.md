# Demo → Live-Demo Funnel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reframe the `/demo` route from a stale mocked clone into an honest teaser that funnels prospects to a booked live demo, with a correctness pass on vocabulary/notification-rules and clip-slot teasers for the marquee features a web mock can't show truthfully.

**Architecture:** All work is inside `client/src/portal/pages/demo/` plus two shared files (`client/src/lib/default-colors.ts`, `client/src/portal/pages/portal-landing.tsx`). No server, no backend, no new dependencies. Booking is a single config constant surfaced through a reusable button. Marquee features become a reusable teaser component (clip if present, else "book a demo" CTA) mounted as real nav items and a modal tab.

**Tech Stack:** React 18 + TypeScript, Wouter, Tailwind (existing `otto-*` design tokens), shadcn/ui (Radix), lucide-react icons. Tests: Node's built-in `node:test` run via `tsx --test` (matches the existing `test:desktop-claims` script).

## Global Constraints

- No new npm dependencies. No server/backend changes.
- `BOOK_DEMO_URL` is the single booking config constant, placeholder until the founder supplies the real cal.com link; mark it with a `// ponytail:` comment.
- In `default-colors.ts`, change **labels only** — status/destination **ids stay stable** so all seed data keeps resolving.
- Do **not** edit the `version` field in `package.json` (adding a `scripts` entry is fine).
- Reuse existing demo styling tokens: `otto-ink`, `otto-ink-muted`, `otto-hairline`, `otto-paper`, `otto-indigo`, `otto-indigo-soft`, `shadow-otto-sm`.
- Clips are optional and non-blocking: a teaser with a null clip shows the CTA, never a broken video.
- Marquee features are **teasers only** — no real interactive mocks.

---

### Task 1: Vocabulary correctness (statuses, labs, Delayed) + consistency test

**Files:**
- Modify: `client/src/lib/default-colors.ts` (statuses + destinations, labels only)
- Modify: `client/src/portal/pages/demo/demo-data.ts` (free-text lab names in comments)
- Modify: `package.json` (add `test:demo-data` script)
- Test: `client/src/portal/pages/demo/demo-data.consistency.test.ts` (create)

**Interfaces:**
- Consumes: `DEFAULT_STATUS_COLORS`, `DEFAULT_DESTINATION_COLORS` from `@/lib/default-colors`; `DEMO_JOBS`, `DEMO_ARCHIVED_JOBS`, `DEMO_COMMENTS` from `@/portal/pages/demo/demo-data`.
- Produces: nothing consumed by later tasks (self-contained correctness fix).

- [ ] **Step 1: Write the failing test**

Create `client/src/portal/pages/demo/demo-data.consistency.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_STATUS_COLORS,
  DEFAULT_DESTINATION_COLORS,
} from "@/lib/default-colors";
import {
  DEMO_JOBS,
  DEMO_ARCHIVED_JOBS,
  DEMO_COMMENTS,
} from "@/portal/pages/demo/demo-data";

const STALE_LABELS = [
  "In Progress",
  "Completed",
  "Job Created",
  "Vision Lab",
  "EyeTech Labs",
  "Premium Optics",
];

test("every job status id resolves to a default status", () => {
  const ids = new Set(DEFAULT_STATUS_COLORS.map((s) => s.id));
  for (const j of DEMO_JOBS) {
    assert.ok(ids.has(j.status), `job ${j.id} has unknown status "${j.status}"`);
  }
  for (const a of DEMO_ARCHIVED_JOBS) {
    assert.ok(ids.has(a.finalStatus), `archived ${a.id} finalStatus "${a.finalStatus}"`);
    if (a.previousStatus) {
      assert.ok(ids.has(a.previousStatus), `archived ${a.id} previousStatus "${a.previousStatus}"`);
    }
  }
});

test("every order destination id resolves to a default destination", () => {
  const ids = new Set(DEFAULT_DESTINATION_COLORS.map((d) => d.id));
  for (const j of DEMO_JOBS) {
    assert.ok(ids.has(j.orderDestination), `job ${j.id} destination "${j.orderDestination}"`);
  }
  for (const a of DEMO_ARCHIVED_JOBS) {
    assert.ok(ids.has(a.orderDestination), `archived ${a.id} destination "${a.orderDestination}"`);
  }
});

test("default pipeline uses optical-lab vocabulary and includes Delayed", () => {
  const labels = DEFAULT_STATUS_COLORS.map((s) => s.label);
  assert.ok(labels.includes("Lab Processing"), "expected 'Lab Processing'");
  assert.ok(labels.includes("Dispensed"), "expected 'Dispensed'");
  assert.ok(labels.includes("Delayed"), "expected 'Delayed'");
});

test("no stale vocabulary remains in default labels", () => {
  const labels = [
    ...DEFAULT_STATUS_COLORS.map((s) => s.label),
    ...DEFAULT_DESTINATION_COLORS.map((d) => d.label),
  ];
  for (const stale of STALE_LABELS) {
    assert.ok(!labels.includes(stale), `stale label still present: "${stale}"`);
  }
});

test("no stale lab names remain in demo comment text", () => {
  const staleInText = ["Vision Lab", "EyeTech", "Premium Optics"];
  for (const c of DEMO_COMMENTS) {
    for (const s of staleInText) {
      assert.ok(!c.content.includes(s), `comment ${c.id} still names "${s}"`);
    }
  }
});
```

- [ ] **Step 2: Add the npm script and run the test to verify it fails**

Add to `package.json` `scripts` (leave `version` untouched):

```json
"test:demo-data": "tsx --test client/src/portal/pages/demo/demo-data.consistency.test.ts"
```

Run: `npm run test:demo-data`
Expected: FAIL — the "no stale vocabulary" and "optical-lab vocabulary / Delayed" and "no stale lab names in comments" tests fail (current labels are `In Progress`/`Completed`/`Job Created`/`Vision Lab`/…, no `Delayed`, and comments still say `Vision Lab`/`EyeTech`/`Premium Optics`).

- [ ] **Step 3: Relabel statuses + insert Delayed in `default-colors.ts`**

Replace the entire `DEFAULT_STATUS_COLORS` array (lines 9–59) with:

```ts
export const DEFAULT_STATUS_COLORS: ColorDefinition[] = [
  { id: 'job_created', label: 'Created', hsl: '217 91% 50%', hex: '#0B6BCB', order: 1 },
  { id: 'ordered', label: 'Ordered', hsl: '220 25% 45%', hex: '#566585', order: 2 },
  { id: 'in_progress', label: 'Lab Processing', hsl: '25 95% 45%', hex: '#E07006', order: 3 },
  { id: 'delayed', label: 'Delayed', hsl: '43 96% 40%', hex: '#CA8A04', order: 4 },
  { id: 'quality_check', label: 'Quality Check', hsl: '270 55% 48%', hex: '#7C37BE', order: 5 },
  { id: 'ready_for_pickup', label: 'Ready for Pickup', hsl: '142 76% 32%', hex: '#138D3E', order: 6 },
  { id: 'completed', label: 'Dispensed', hsl: '250 65% 50%', hex: '#5038CC', order: 7 },
  { id: 'cancelled', label: 'Cancelled', hsl: '0 72% 48%', hex: '#D32F2F', order: 8 },
];
```

- [ ] **Step 4: Relabel destinations to real vendors in `default-colors.ts`**

Replace the entire `DEFAULT_DESTINATION_COLORS` array (lines 92–114) with:

```ts
export const DEFAULT_DESTINATION_COLORS: ColorDefinition[] = [
  { id: 'vision_lab', label: 'Hoya', hsl: '220 65% 45%', hex: '#2952BD', order: 1 },
  { id: 'eyetech_labs', label: 'Essilor', hsl: '160 60% 35%', hex: '#238F6E', order: 2 },
  { id: 'premium_optics', label: 'Zeiss', hsl: '35 80% 40%', hex: '#B87A14', order: 3 },
];
```

- [ ] **Step 5: Update free-text lab names in demo comments**

In `client/src/portal/pages/demo/demo-data.ts`, replace the vendor names inside `DEMO_COMMENTS` content strings (ids `c-01`, `c-03`, `c-19` say "Vision Lab"; `c-thompson-david-1`, `c-07`, `c-21` say "EyeTech"; `c-thompson-kevin-1`, `c-16`, `c-22` say "Premium Optics"):

- Replace every `Vision Lab` → `Hoya`
- Replace every `EyeTech` → `Essilor`
- Replace every `Premium Optics` → `Zeiss`

(Nine comment strings total; the ids/statuses/destinations are unchanged.)

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm run test:demo-data`
Expected: PASS — all five tests green.

- [ ] **Step 7: Commit**

```bash
git add client/src/lib/default-colors.ts client/src/portal/pages/demo/demo-data.ts client/src/portal/pages/demo/demo-data.consistency.test.ts package.json
git commit -m "fix(demo): optical-lab vocabulary + Delayed status; real lab names

Relabel statuses (Lab Processing/Dispensed/Created), add Delayed, swap
invented labs for Hoya/Essilor/Zeiss. Add a consistency test guarding
id references and stale-term regressions."
```

---

### Task 2: Notification-rules UI correctness (drop toggle + roles)

**Files:**
- Modify: `client/src/portal/pages/demo/components/demo-notification-rules.tsx`

**Interfaces:**
- Consumes: existing `useDemoContext()` (`notificationRules`, `officeSettings`). No new exports.
- Produces: nothing for later tasks.

Desktop intentionally removed the per-rule enable toggle and role picker; rules are always-on and always notify the whole team. Remove those two controls and the disabled-dimming; add a helper line.

- [ ] **Step 1: Remove the `Switch` import**

Delete line 4: `import { Switch } from "@/components/ui/switch";`

- [ ] **Step 2: Remove the disabled-dimming on the card**

Change (line ~60):

```tsx
<Card key={rule.id} className={!rule.enabled ? "opacity-60" : ""}>
```

to:

```tsx
<Card key={rule.id}>
```

- [ ] **Step 3: Remove the Enabled/Disabled toggle block**

Delete this block (lines ~74–77):

```tsx
                        <div className="flex items-center gap-2">
                          <Switch checked={rule.enabled} onCheckedChange={handleDemoAction} />
                          <span className="text-sm font-medium">{rule.enabled ? "Enabled" : "Disabled"}</span>
                        </div>
```

- [ ] **Step 4: Replace the "Notify Roles" line with an always-on helper**

Replace this block (lines ~81–86):

```tsx
                        <p>
                          <span className="font-medium">Notify Roles:</span>{" "}
                          {Array.isArray(rule.notifyRoles)
                            ? rule.notifyRoles.map((r) => r.charAt(0).toUpperCase() + r.slice(1)).join(", ")
                            : "None"}
                        </p>
```

with:

```tsx
                        <p><span className="font-medium">Notifies:</span> Your full team</p>
```

- [ ] **Step 5: Verify in the browser preview**

Start the dev preview (`npm run dev`, port 5000) if not running, open `/demo`, skip to the demo, open **Overdue Rules** in the sidebar.
Expected: each rule shows the status badge, "Max Days", and "Notifies: Your full team" — **no** Enabled/Disabled switch, **no** Notify Roles list, no dimmed cards. No console errors.

- [ ] **Step 6: Commit**

```bash
git add client/src/portal/pages/demo/components/demo-notification-rules.tsx
git commit -m "fix(demo): overdue rules are always-on, notify full team

Drop the per-rule enable toggle and role picker the desktop removed."
```

---

### Task 3: Booking config + BookDemoButton

**Files:**
- Create: `client/src/portal/pages/demo/demo-config.ts`
- Create: `client/src/portal/pages/demo/components/demo-book-demo-button.tsx`

**Interfaces:**
- Produces:
  - `BOOK_DEMO_URL: string` and `DEMO_CLIPS: Record<DemoClipKey, string | null>` and `type DemoClipKey = "tracking" | "order_sheets" | "analytics"` from `../demo-config`.
  - Default export `BookDemoButton` (props: `label?: string`, `size?: "sm" | "default" | "lg"`, `variant?: "default" | "outline" | "ghost"`, `className?: string`) from `./demo-book-demo-button`.

- [ ] **Step 1: Create the config**

Create `client/src/portal/pages/demo/demo-config.ts`:

```ts
// ponytail: single booking constant. Swap for the real scheduling link
// (cal.com / Calendly) when the founder provides it — this is the only
// place the URL lives.
export const BOOK_DEMO_URL = "https://cal.com/otto/demo";

export type DemoClipKey = "tracking" | "order_sheets" | "analytics";

// Drop a 60–90s clip URL here when produced. null → the teaser shows the
// "book a demo" CTA instead of a video, so launch never blocks on video.
export const DEMO_CLIPS: Record<DemoClipKey, string | null> = {
  tracking: null,
  order_sheets: null,
  analytics: null,
};
```

- [ ] **Step 2: Create the button**

Create `client/src/portal/pages/demo/components/demo-book-demo-button.tsx`:

```tsx
import { Button } from "@/components/ui/button";
import { CalendarClock } from "lucide-react";
import { BOOK_DEMO_URL } from "../demo-config";

interface Props {
  label?: string;
  size?: "sm" | "default" | "lg";
  variant?: "default" | "outline" | "ghost";
  className?: string;
}

export default function BookDemoButton({
  label = "Book a live demo",
  size = "default",
  variant = "default",
  className,
}: Props) {
  return (
    <Button asChild size={size} variant={variant} className={className}>
      <a href={BOOK_DEMO_URL} target="_blank" rel="noopener noreferrer">
        <CalendarClock className="mr-2 h-4 w-4" />
        {label}
      </a>
    </Button>
  );
}
```

- [ ] **Step 3: Verify it compiles**

Open `/demo` in the preview (the module isn't mounted yet, but Vite will type/parse it once imported in later tasks). Confirm no Vite errors after saving. (No UI change yet.)

- [ ] **Step 4: Commit**

```bash
git add client/src/portal/pages/demo/demo-config.ts client/src/portal/pages/demo/components/demo-book-demo-button.tsx
git commit -m "feat(demo): BOOK_DEMO_URL config + BookDemoButton"
```

---

### Task 4: DemoFeatureTeaser component

**Files:**
- Create: `client/src/portal/pages/demo/components/demo-feature-teaser.tsx`

**Interfaces:**
- Consumes: `DEMO_CLIPS`, `DemoClipKey` from `../demo-config`; `BookDemoButton` from `./demo-book-demo-button`.
- Produces: default export `DemoFeatureTeaser` with props `title: string`, `pitch: string`, `clipKey?: DemoClipKey`, `bullets?: string[]`.

- [ ] **Step 1: Create the teaser**

Create `client/src/portal/pages/demo/components/demo-feature-teaser.tsx`:

```tsx
import { Sparkles } from "lucide-react";
import { DEMO_CLIPS, type DemoClipKey } from "../demo-config";
import BookDemoButton from "./demo-book-demo-button";

interface Props {
  title: string;
  pitch: string;
  clipKey?: DemoClipKey;
  bullets?: string[];
}

export default function DemoFeatureTeaser({ title, pitch, clipKey, bullets }: Props) {
  const clip = clipKey ? DEMO_CLIPS[clipKey] : null;

  return (
    <div className="mx-auto max-w-2xl py-8">
      <div className="rounded-2xl border border-otto-hairline bg-white dark:bg-gray-900 p-8 shadow-otto-sm">
        <div className="flex items-center gap-2 text-otto-indigo mb-3">
          <Sparkles className="h-4 w-4" />
          <span className="text-xs font-semibold uppercase tracking-[0.15em]">In the full app</span>
        </div>
        <h2 className="font-display text-2xl font-semibold text-otto-ink dark:text-gray-100 mb-2">
          {title}
        </h2>
        <p className="text-otto-ink-muted leading-relaxed mb-5">{pitch}</p>

        {clip ? (
          <video
            src={clip}
            controls
            playsInline
            className="w-full rounded-xl border border-otto-hairline mb-5 bg-black"
          />
        ) : (
          <div className="mb-5 aspect-video w-full rounded-xl border border-dashed border-otto-hairline bg-otto-paper grid place-items-center text-otto-ink-muted text-sm px-6 text-center">
            See this in a 15-minute live walkthrough.
          </div>
        )}

        {bullets && bullets.length > 0 && (
          <ul className="mb-6 space-y-1.5 text-sm text-otto-ink-muted">
            {bullets.map((b) => (
              <li key={b} className="flex items-start gap-2">
                <span className="mt-1.5 h-1 w-1 rounded-full bg-otto-indigo shrink-0" />
                {b}
              </li>
            ))}
          </ul>
        )}

        <BookDemoButton label="See it live — book a demo" />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify it compiles**

Save and confirm no Vite errors. (Mounted in Tasks 5–6.)

- [ ] **Step 3: Commit**

```bash
git add client/src/portal/pages/demo/components/demo-feature-teaser.tsx
git commit -m "feat(demo): DemoFeatureTeaser (clip slot or book-a-demo CTA)"
```

---

### Task 5: Marquee nav + teaser surfaces (sidebar, topbar, demo-page)

**Files:**
- Modify: `client/src/portal/pages/demo/components/demo-sidebar.tsx`
- Modify: `client/src/portal/pages/demo/components/demo-topbar.tsx`
- Modify: `client/src/portal/pages/demo/demo-page.tsx`

**Interfaces:**
- Consumes: `DemoFeatureTeaser` from `./components/demo-feature-teaser` (Task 4).
- Adds new `activeTab` string values: `"order-sheets"`, `"analytics"`, `"more"` (activeTab is typed `string`, no type change needed). Demotes `"tablet"` under a Beta section.

- [ ] **Step 1: Sidebar — add icons, add Order Sheets / Analytics / More, demote Tablet to Beta**

In `demo-sidebar.tsx`, extend the icon import (line 4–15) to add `BarChart3`, `FolderInput`, `LayoutGrid`:

```tsx
import {
  Briefcase,
  Archive,
  AlertTriangle,
  Star,
  Bell,
  Settings,
  Tablet,
  PanelLeft,
  PanelLeftClose,
  MoreVertical,
  BarChart3,
  FolderInput,
  LayoutGrid,
} from "lucide-react";
```

Replace the `officeItems` definition (lines 54–58) with three arrays:

```tsx
  const officeItems: NavItem[] = [
    { id: "order-sheets", label: "Order Sheets", icon: FolderInput },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "notification-rules", label: "Overdue Rules", icon: Bell },
    { id: "settings", label: "Settings", icon: Settings },
    { id: "more", label: "More features", icon: LayoutGrid },
  ];

  const betaItems: NavItem[] = [
    { id: "tablet", label: "Tablet View", icon: Tablet },
  ];
```

Replace the Office-section render block (lines 175–182) with the Office section plus a new Beta section:

```tsx
        {/* Office section */}
        {!collapsed && (
          <div className="text-[10px] uppercase tracking-[0.12em] text-otto-ink-muted font-semibold px-3 pt-4 pb-1.5">
            Office
          </div>
        )}
        {collapsed && <div className="h-3" />}
        {officeItems.map(renderItem)}

        {/* Beta section */}
        {!collapsed && (
          <div className="text-[10px] uppercase tracking-[0.12em] text-otto-ink-muted font-semibold px-3 pt-4 pb-1.5">
            Beta
          </div>
        )}
        {collapsed && <div className="h-3" />}
        {betaItems.map(renderItem)}
```

- [ ] **Step 2: Topbar — add labels for the new tabs**

In `demo-topbar.tsx`, extend the `TAB_LABELS` map (lines 6–14):

```tsx
const TAB_LABELS: Record<string, string> = {
  all: "Worklist",
  important: "Starred",
  overdue: "Overdue",
  past: "Past Jobs",
  tablet: "Tablet View",
  "order-sheets": "Order Sheets",
  analytics: "Analytics",
  more: "More features",
  "notification-rules": "Overdue Rules",
  settings: "Settings",
};
```

- [ ] **Step 3: demo-page — render the three teasers**

In `demo-page.tsx`, add the import (after line 18):

```tsx
import DemoFeatureTeaser from "./components/demo-feature-teaser";
```

In `DemoContent`, add these render branches inside the `<div className="p-6">` block, after the existing `settings` line (line 47):

```tsx
              {activeTab === "order-sheets" && (
                <DemoFeatureTeaser
                  title="Order-sheet automation"
                  pitch="Point Otto at the folder your scanner or EHR drops order sheets into. It reads each one, creates the job automatically, and routes anything it's unsure about to a Needs-attention queue — correct it once and Otto remembers next time."
                  clipKey="order_sheets"
                  bullets={[
                    "Watch a folder — no manual re-typing",
                    "Low-confidence scans land in Needs attention",
                    "Learns your corrections over time",
                  ]}
                />
              )}
              {activeTab === "analytics" && (
                <DemoFeatureTeaser
                  title="Analytics & reporting"
                  pitch="See backlog health, throughput, and how long jobs really take — filtered by date range, job type, and lab."
                  clipKey="analytics"
                  bullets={[
                    "Median & 90th-percentile completion time",
                    "Redo and cancellation rates",
                    "Overdue and starred watchlists",
                  ]}
                />
              )}
              {activeTab === "more" && (
                <DemoFeatureTeaser
                  title="More in the full app"
                  pitch="The desktop app also includes:"
                  bullets={[
                    "Team & seat management",
                    "EHR / CSV import with saved column mappings",
                    "Attachments — insurance cards, Rx scans, lab receipts",
                    "Per-status patient SMS templates",
                    "Tray-number mode for name-free privacy",
                  ]}
                />
              )}
```

- [ ] **Step 4: Verify in the browser preview**

Open `/demo`, skip into the demo. In the sidebar confirm: an **Office** group now has Order Sheets, Analytics, Overdue Rules, Settings, More features; a **Beta** group holds Tablet View. Click Order Sheets, Analytics, and More features — each shows a teaser card (dashed "See this in a 15-minute live walkthrough" placeholder + bullets + "See it live — book a demo" button). The topbar title updates for each. No console errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/portal/pages/demo/components/demo-sidebar.tsx client/src/portal/pages/demo/components/demo-topbar.tsx client/src/portal/pages/demo/demo-page.tsx
git commit -m "feat(demo): Order Sheets / Analytics / More teasers; demote Tablet to Beta"
```

---

### Task 6: Patient tracking tab in the job-detail modal

**Files:**
- Modify: `client/src/portal/pages/demo/components/demo-job-detail-modal.tsx`

**Interfaces:**
- Consumes: `DemoFeatureTeaser` from `./demo-feature-teaser` (Task 4). Adds `"tracking"` as a `selectedJobDetailTab` value (typed `string`, no type change).

- [ ] **Step 1: Add imports**

Add `Share2` to the existing lucide import in `demo-job-detail-modal.tsx`, and import the teaser. Add near the other component imports:

```tsx
import DemoFeatureTeaser from "./demo-feature-teaser";
```

Add `Share2` to the lucide-react import list (alongside `Info`, `MessageSquare`, `Link2`).

- [ ] **Step 2: Add the "Patient tracking" tab trigger**

In the `<TabsList>`, insert this trigger immediately after the `comments` `<TabsTrigger>` (after line 195, before the `{linkedJobs.length > 0 && (` related trigger):

```tsx
              <TabsTrigger
                value="tracking"
                className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-otto-ink data-[state=active]:dark:text-gray-100 data-[state=active]:border-b-2 data-[state=active]:border-otto-ink dark:data-[state=active]:border-gray-100 rounded-none px-3.5 py-2.5 -mb-px text-[13px] font-medium text-otto-ink-muted hover:text-otto-ink dark:hover:text-gray-200 gap-1.5"
              >
                <Share2 className="h-[14px] w-[14px]" />
                Patient tracking
              </TabsTrigger>
```

- [ ] **Step 3: Add the "Patient tracking" tab content**

Immediately after the Comments `</TabsContent>` (line ~454), add:

```tsx
            {/* Patient tracking tab */}
            <TabsContent value="tracking" className="flex-1 min-h-0 overflow-y-auto m-0 p-4">
              <DemoFeatureTeaser
                title="Patient tracking links"
                pitch="Every job can get a private, no-login status page for the patient — no PHI, just where their order is. Share it by text or QR; you control what each status reveals."
                clipKey="tracking"
                bullets={[
                  "Auto-generated per job (opt-out anytime)",
                  "QR code + copy-ready patient message",
                  "Patient sees status, never your internal notes",
                ]}
              />
            </TabsContent>
```

- [ ] **Step 4: Verify in the browser preview**

Open `/demo`, click any job row to open its detail modal. Confirm a **Patient tracking** tab (Share2 icon) appears between Comments and Related. Click it → the tracking teaser renders with the book CTA. Overview/Comments/Related still work. No console errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/portal/pages/demo/components/demo-job-detail-modal.tsx
git commit -m "feat(demo): Patient tracking tab in job detail (teaser)"
```

---

### Task 7: Booking CTAs at demo exits (banner, chooser, walkthrough)

**Files:**
- Modify: `client/src/portal/pages/demo/components/demo-banner.tsx`
- Modify: `client/src/portal/pages/demo/components/demo-chooser.tsx`
- Modify: `client/src/portal/pages/demo/components/demo-setup-walkthrough.tsx`

**Interfaces:**
- Consumes: `BookDemoButton` from `./demo-book-demo-button` (Task 3).

- [ ] **Step 1: Banner — add "Book a live demo" as the primary CTA**

In `demo-banner.tsx`, add the import:

```tsx
import BookDemoButton from "./demo-book-demo-button";
```

Replace the CTA group (lines 19–29 — the `<div className="flex items-center gap-2 shrink-0">` through the `Start Free Trial` `</Button>`) so booking leads and trial follows:

```tsx
        <div className="flex items-center gap-2 shrink-0">
          <BookDemoButton size="sm" className="h-7 text-xs px-3" />
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-3"
            asChild
          >
            <Link href="/signup">
              Start Free Trial
              <ArrowRight className="h-3 w-3 ml-1" />
            </Link>
          </Button>
```

(Leave the dismiss `<button>` that follows unchanged.)

- [ ] **Step 2: Chooser — add a booking link in the footer**

In `demo-chooser.tsx`, add the import:

```tsx
import BookDemoButton from "./demo-book-demo-button";
```

Replace the footer (lines 108–118) with a two-action footer:

```tsx
      <footer className="px-6 py-4 flex items-center justify-center gap-2 border-t border-otto-hairline bg-white">
        <Button
          variant="ghost"
          size="sm"
          className="text-otto-ink-muted hover:text-otto-ink"
          onClick={() => (window.location.href = "/")}
          data-testid="demo-chooser-back-home"
        >
          ← Back to home
        </Button>
        <span className="text-otto-hairline">·</span>
        <BookDemoButton variant="ghost" size="sm" label="Book a live demo" />
      </footer>
```

- [ ] **Step 3: Walkthrough — add a booking CTA to the Done step**

In `demo-setup-walkthrough.tsx`, add the import:

```tsx
import BookDemoButton from "./demo-book-demo-button";
```

In `DoneBody`, after the closing paragraph (the `<p>` ending "…whenever you want." near line 297), add a CTA row before the component's closing tag:

```tsx
      <div className="mt-6">
        <BookDemoButton label="Book a live demo with us" />
      </div>
```

(The Done-step copy mentioning "tracking links, reporting" is now honest — those surfaces exist as teasers from Tasks 5–6 — so leave the copy as-is.)

- [ ] **Step 4: Verify in the browser preview**

- Reload `/demo` at the chooser → footer shows "Back to home · Book a live demo"; clicking Book opens `BOOK_DEMO_URL` in a new tab.
- Choose "Walk through setup", advance to the last step → "Book a live demo with us" button present and opens the URL.
- In the main demo, the top banner shows "Book a live demo" (primary) + "Start Free Trial". No console errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/portal/pages/demo/components/demo-banner.tsx client/src/portal/pages/demo/components/demo-chooser.tsx client/src/portal/pages/demo/components/demo-setup-walkthrough.tsx
git commit -m "feat(demo): book-a-live-demo CTAs at banner, chooser, walkthrough exits"
```

---

### Task 8: Landing-page booking CTAs

**Files:**
- Modify: `client/src/portal/pages/portal-landing.tsx`

**Interfaces:**
- Consumes: `BookDemoButton` from `./demo/components/demo-book-demo-button` (Task 3).

- [ ] **Step 1: Import the button**

Add near the top imports of `portal-landing.tsx`:

```tsx
import BookDemoButton from "./demo/components/demo-book-demo-button";
```

- [ ] **Step 2: Hero — add "Book a live demo" beside "Try the live demo"**

In the hero CTA row, immediately after the `button-hero-try-demo` `</Button>` (line 262), add:

```tsx
                <BookDemoButton
                  size="lg"
                  variant="outline"
                  label="Book a live demo"
                  className="border-otto-hairline bg-white/70 px-8 text-otto-ink backdrop-blur transition-colors hover:bg-white dark:bg-white/5 dark:text-gray-100 dark:hover:bg-white/10"
                />
```

- [ ] **Step 3: Final CTA — add "Book a live demo" beside the final demo button**

Immediately after the `button-final-demo` `</Button>` (line 797), add:

```tsx
                <BookDemoButton
                  size="lg"
                  variant="outline"
                  label="Book a live demo"
                  className="border-white/40 bg-transparent px-8 text-white hover:bg-white/10 hover:text-white"
                />
```

- [ ] **Step 4: Verify in the browser preview**

Open `/` (landing). Confirm both the hero and the final CTA rows now show three actions: "Start free trial", "Try the live demo", "Book a live demo". The Book button opens `BOOK_DEMO_URL` in a new tab. Layout wraps cleanly on a narrow width (`preview_resize`). No console errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/portal/pages/portal-landing.tsx
git commit -m "feat(portal): book-a-live-demo CTA on landing hero + final sections"
```

---

## Self-Review

**Spec coverage** (against `2026-07-01-demo-live-demo-funnel-design.md`):
- §1 correctness — statuses/labs/Delayed → Task 1; notification-rules → Task 2; Tablet demote → Task 5; walkthrough copy reconciled (now honest via Tasks 5–6) → Task 7 Step 3.
- §2 booking — `BOOK_DEMO_URL` + `BookDemoButton` → Task 3; banner/chooser/walkthrough → Task 7; landing → Task 8; marquee-teaser CTAs → Tasks 5–6 (via `DemoFeatureTeaser`).
- §3 marquee — `DemoFeatureTeaser` → Task 4; Order Sheets/Analytics/More → Task 5; Patient tracking tab → Task 6.
- §5 verification — consistency test → Task 1; browser preview on every visual task.
- Out-of-scope items (no backend, no real mocks, no team/computers/import screens) are respected — the excluded features appear only as the "More features" teaser list.

**Placeholder scan:** No "TBD/TODO/handle edge cases". The one intentional placeholder value (`BOOK_DEMO_URL = "https://cal.com/otto/demo"`) is a real, working URL shape flagged with `// ponytail:` and called out in Global Constraints as founder-supplied — not a plan gap.

**Type consistency:** `DemoClipKey` = `"tracking" | "order_sheets" | "analytics"` defined in Task 3; `DEMO_CLIPS` keyed by it; `DemoFeatureTeaser.clipKey?: DemoClipKey` (Task 4) — teaser callers use `"order_sheets"` (Task 5), `"analytics"` (Task 5), `"tracking"` (Task 6), and the "More" teaser passes no `clipKey` (allowed — optional). `BookDemoButton` prop set is identical everywhere it's consumed (Tasks 5–8). New `activeTab`/`selectedJobDetailTab` values are plain strings — no union to keep in sync.
