# Demo → Live-Demo Funnel — Design

**Date:** 2026-07-01
**Repo:** otto-web
**Surface:** `/demo` (public interactive product demo, linked from the marketing landing page as "Try the live demo")

## Problem

The `/demo` route is a faithful but **stale** clone of the desktop app's core worklist/detail/settings loop. It drifted out of sync with the current desktop app: it shows controls the desktop intentionally removed, uses generic (non–optical-lab) vocabulary, and shows none of the product's marquee capabilities (patient tracking links, order-sheet automation, analytics, imports). Because it's the "Try the live demo" CTA, a stale demo actively misrepresents the product to prospects.

## Goal & Strategy

Give prospective users the most convincing experience possible **at the lowest ongoing maintenance cost**. A founder-led live demo is the highest-conviction path for serious buyers and is inherently better at showing the native/desktop-only features (folder-watching order-sheet automation, LAN Host/Client, the patient-facing tracking page). A self-serve mocked clone rots (that is why we are here) and under-sells those features.

**Chosen direction:** keep a *lightweight, honest* interactive demo, but shrink its job — it is a **teaser that funnels serious buyers to a booked live demo with the founder.**

Decisions locked during brainstorming:
- **Direction:** Teaser → live demo (not a fuller mocked clone, not full deletion).
- **Booking mechanism:** a scheduling link (cal.com / Calendly-style). Wired as one config constant, no backend.
- **Marquee-feature treatment:** clip-slot with CTA fallback — a video slot per feature that plays a 60–90s clip if present, otherwise shows a teaser card + "book a demo" CTA. Never blocks launch on video production.

## Scope

Three workstreams, all inside `client/src/portal/pages/demo/` plus two shared files. No server changes, no new dependencies, no new backend.

### 1. Correctness pass — stop the demo misrepresenting the product

| File | Change |
|------|--------|
| `client/src/lib/default-colors.ts` | Relabel statuses (ids unchanged): `Job Created`→`Created`, `In Progress`→`Lab Processing`, `Completed`→`Dispensed`. Insert a new `delayed` status **"Delayed"** after `in_progress` (order 4), renumber the rest, assign a palette color (suggest `#B05C1A` / `25 75% 40%`, tunable). Relabel destinations: `Vision Lab`→**Hoya**, `EyeTech Labs`→**Essilor**, `Premium Optics`→**Zeiss**. |
| `demo-data.ts` | Update the handful of free-text comment strings that name "Vision Lab / EyeTech / Premium Optics" to the new vendor labels so copy stays consistent. (Seed data references statuses/labs by **id**, so relabels propagate automatically; only free-text needs touching.) |
| `components/demo-notification-rules.tsx` | Remove the per-rule **Enabled/Disabled `<Switch>`** (and the `Enabled/Disabled` span), the **"Notify Roles"** line, and the `opacity-60` dimming for disabled rules. Replace with helper text: **"Always on — notifies your full team."** Matches desktop, which deliberately removed both controls (rules are always-on and always notify owner+manager+staff; silencing = delete the rule). |
| `components/demo-sidebar.tsx` | Demote **Tablet View** (desktop currently hides this tab): move it below a "Beta" divider — keep it discoverable but no longer a headline nav item. (Chosen over removal so the surface stays reachable.) |
| `components/demo-setup-walkthrough.tsx` | Reconcile the Done-step copy so it only promises what the demo delivers — with §3 in place, "tracking links" and "reporting" are delivered as teaser surfaces, so the copy can stay but should point at those. |

Rationale: highest value-per-effort. Most of this is centralized label edits + deleting two UI blocks. It makes the demo honest and strengthens the "built for optical labs" positioning with real vendor names and domain vocabulary.

### 2. Booking CTA — one constant, surfaced at every exit

- **New file `demo-config.ts`** exporting:
  - `BOOK_DEMO_URL` — the founder's scheduling link. Placeholder value + a `ponytail:` marker so it is swapped in one place. (**Open item:** founder to provide the real URL.)
  - `DEMO_CLIPS` — a `Record<featureKey, string | null>` mapping each marquee feature to a clip URL (null until a clip exists).
- **New reusable `<BookDemoButton>`** — opens `BOOK_DEMO_URL` in a new tab (`target="_blank" rel="noopener noreferrer"`). Label: "Book a live demo."
- **Placement:** the demo **banner** (persistent), the **chooser** screen, the **end of the walkthrough**, inside each marquee teaser (§3), and a matching "Book a live demo" CTA on the landing page (`portal-landing.tsx`) beside the existing "Try the live demo" buttons (included — the funnel's whole point is that every exit leads to booking).

### 3. Marquee features — show breadth honestly via clip-slot teasers

The desktop's headline features that a web mock cannot show truthfully become **teaser surfaces**, so the demo's nav/UI breadth matches the real app (this also closes the "sidebar missing Analytics/Order Sheets" divergence).

- **New reusable `<DemoFeatureTeaser>`** — props: `title`, one-line `pitch`, `clipKey`. Renders:
  - the pitch,
  - a **clip slot**: `DEMO_CLIPS[clipKey]` present → `<video controls>`; absent → a poster/illustration placeholder,
  - a **"See it live — book a demo"** CTA (`<BookDemoButton>`).
- **Surfaced as real nav/tabs:**
  - Sidebar: **Order Sheets** (automation), **Analytics** (reporting) — each opens a `<DemoFeatureTeaser>`.
  - Job-detail modal (`demo-job-detail-modal.tsx`): add a **Patient tracking** tab (matches desktop's 4th tab) rendering a `<DemoFeatureTeaser>`.
  - A single **"More in the full app"** teaser listing team management, EHR/CSV import, attachments, and SMS templates — conveys breadth without building each screen. (Included.)

## Out of Scope (YAGNI)

- No real interactive tracking-link / order-sheet / analytics mocks — teasers only.
- No contact form, no server email path, no backend of any kind (scheduling link handles booking).
- No dedicated Team / Computers / Import / Bulk-add / SMS / Attachments screens — folded into the optional "More in the full app" teaser.
- No change to the demo's core interactive surfaces (worklist, job detail, past jobs, overdue, settings viewer) beyond the correctness pass.

## Verification

- **One assert-based check** (the only non-trivial logic is the relabel + `Delayed` insertion): a small script/test asserting that (a) every `status` and `orderDestination` id referenced in `demo-data.ts` resolves to a label in `default-colors.ts`, and (b) no default status/destination label is still a stale term (`In Progress`, `Completed`, `Job Created`, `Vision Lab`, `EyeTech Labs`, `Premium Optics`). Fails loudly if a relabel breaks a reference or a stale term survives.
- **Browser preview** for everything visual: notification rules (no toggle/roles, helper text), status/lab labels across worklist/detail/lifecycle, Tablet demoted, the new Order Sheets / Analytics / Patient-tracking teasers, and the booking CTAs opening the scheduling link.

## Open Items (founder-supplied, non-blocking)

- `BOOK_DEMO_URL` — real scheduling link (until then, the placeholder is used).
- Optional 60–90s clips for Order Sheets, Analytics, Patient tracking — drop into `DEMO_CLIPS` when produced; teasers upgrade from CTA-only to clip automatically.

## Files Touched (summary)

**Edit:** `client/src/lib/default-colors.ts`, `demo-data.ts`, `components/demo-notification-rules.tsx`, `components/demo-sidebar.tsx`, `components/demo-setup-walkthrough.tsx`, `components/demo-job-detail-modal.tsx`, `demo-page.tsx` (wire new nav targets), `demo-context.tsx`/`demo-types.ts` (add nav tab keys if the active-tab union is typed), `components/demo-banner.tsx`, `portal-landing.tsx`.
**New:** `demo-config.ts`, `components/demo-book-demo-button.tsx`, `components/demo-feature-teaser.tsx`.
