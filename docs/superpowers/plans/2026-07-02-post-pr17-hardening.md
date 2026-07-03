# Post-PR#15/16/17 Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish what PR #17 started (purge every remaining local-first claim and `/demo` artifact from crawler- and prospect-facing surfaces), polish the landing page (mock vocabulary, numbering, CTA hierarchy, copy dedupe, a11y), and harden the PR #16 Cloud Run tier (pool error handling, graceful shutdown, multi-stage image).

**Architecture:** Two independent streams. **Stream A** (Tasks 1–6) lands on the open `remove-online-demo` branch so PR #17 ships complete. **Stream B** (Tasks 7–9) lands on a new branch `cloud-run-hardening` off `main` as a separate PR (server infra, unrelated to marketing).

**Tech Stack:** React + Tailwind (existing `otto-*` tokens), Express/vite.ts route-meta, `node:test` via `tsx --test`, Docker (node:22-slim), pg + Cloud SQL connector.

## Global Constraints

- Do **not** add any new security/compliance/HIPAA claim anywhere — Otto is not yet HIPAA compliant. Removal only; the truthful per-feature claim "no login, no PHI" on the patient tracking link stays.
- Do **not** edit the `version` field in package.json.
- `client/public/demo-video.mp4` is deliberately kept (hero video). Do not remove it.
- Booking URL is the single constant `BOOK_DEMO_URL` in `client/src/portal/components/book-demo-button.tsx` (`https://calendly.com/peter-hyung-cho/30min`).
- Product vocabulary: statuses `Created / Ordered / Lab Processing / Delayed / Quality Check / Ready for Pickup / Dispensed / Cancelled`; labs `Hoya / Essilor / Zeiss`.
- No new npm dependencies.

---

## Stream A — complete PR #17 (branch: `remove-online-demo`)

### Task 1: Banned-claims regression test + purge crawler-facing metadata

**Files:**
- Test: `server/marketing-claims.test.ts` (create)
- Modify: `package.json` (add script), `client/public/llms.txt`, `client/public/sitemap.xml`, `server/vite.ts`, `server/index.ts`, `seo_strategy.md`

**Interfaces:**
- Produces: `npm run test:marketing-claims` — the regression guard later tasks and future edits rely on.

- [ ] **Step 1: Write the failing test**

Create `server/marketing-claims.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Retired positioning (HIPAA/cloud pivot) + removed /demo surface must not
// reappear in prospect- or crawler-facing sources.
const BANNED: RegExp[] = [
  /runs locally/i,
  /local-first/i,
  /never leaves/i,
  /LAN[- ]only/i,
  /stays on (the practice|your)/i,
  /stored locally/i,
  /PHI lives entirely/i,
  /local network/i,
  /office computer/i,
  /portal\/demo/,
];

const FILES = [
  "client/public/llms.txt",
  "client/public/sitemap.xml",
  "server/vite.ts",
  "client/src/portal/pages/portal-auth.tsx",
  "client/src/portal/pages/portal-landing.tsx",
];

for (const f of FILES) {
  test(`no retired positioning in ${f}`, () => {
    const text = readFileSync(f, "utf8");
    for (const re of BANNED) {
      assert.ok(!re.test(text), `${f} matches banned pattern ${re}`);
    }
  });
}
```

Add to `package.json` scripts (after `test:db-source`):

```json
"test:marketing-claims": "tsx --test server/marketing-claims.test.ts",
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm run test:marketing-claims`
Expected: FAIL — llms.txt (`runs locally`, `local-first`, `portal/demo`), sitemap.xml (`portal/demo`), vite.ts (FAQ claims + `/portal/demo` meta), portal-auth.tsx (`stored locally`). portal-landing.tsx should already pass.
Note: if vite.ts fails on a phrase in the get-desktop meta not covered by Step 4, that copy carries the same retired positioning — fix it with the same removal-only approach.

- [ ] **Step 3: Rewrite `client/public/llms.txt`**

Replace the Product Summary paragraph (line 5) with:

```
Otto is a job management system built specifically for optometry practices. It tracks glasses orders (frames, lenses, contacts, sunglasses, and other optical jobs) from creation through pickup, across every staff member in the office, and includes a licensing portal for activation and subscription management.
```

Delete line 12 (`- /portal/demo — Live demo or demo request`).

Replace the Content Boundaries bullet at line 21 with:

```
- Do not describe Otto as an EHR, practice management system, or HIPAA-covered service.
```

(and delete the old line 22, which the new line replaces — keep the US/Canada audience bullet).

Replace the Preferred Citations description (line 28) with:

```
"Otto is a job tracking app for optical dispensaries that helps staff manage glasses orders from creation to pickup."
```

- [ ] **Step 4: Purge `server/vite.ts`**

Delete the entire `FAQ_JSON_LD` block (lines 52–113) and change line 147 from
`jsonLd: [SOFTWARE_APP_JSON_LD, FAQ_JSON_LD],` to `jsonLd: [SOFTWARE_APP_JSON_LD],`.

Delete the entire `/portal/demo` meta block (lines 151–164, the `if (pathname === "/portal/demo") { ... }` statement).

- [ ] **Step 5: Remove the sitemap entry + add a 301**

In `client/public/sitemap.xml`, delete lines 8–12 (the `/portal/demo` `<url>` block).

In `server/index.ts`, directly below the existing root redirect (`app.get("/", ...)`), add:

```ts
// /portal/demo was removed (PR #17) — 301 old indexed links to the landing.
app.get("/portal/demo", (_req, res) => res.redirect(301, "/portal"));
```

In `seo_strategy.md`, delete the `/portal/demo` bullet from the in-scope page list.

- [ ] **Step 6: Run test to verify it passes**

Run: `npm run test:marketing-claims`
Expected: PASS (5/5 files clean). portal-auth.tsx will still FAIL — that is Task 2; if so, note it and proceed (or run only after Task 2 if executing sequentially, expected full PASS after Task 2).

- [ ] **Step 7: Commit**

```bash
git add server/marketing-claims.test.ts package.json client/public/llms.txt client/public/sitemap.xml server/vite.ts server/index.ts seo_strategy.md
git commit -m "fix(seo): purge local-first claims + /demo from crawler metadata; add regression test"
```

### Task 2: Remove locality claims from the signup/login trust box

**Files:**
- Modify: `client/src/portal/pages/portal-auth.tsx:344-355`

- [ ] **Step 1: Replace the trust box content**

Replace:

```tsx
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-5" data-testid="section-trust-copy">
            <p className="text-sm text-gray-700 dark:text-gray-300">
              Otto Portal handles licensing and billing only.
            </p>
            <p className="text-sm text-gray-700 dark:text-gray-300 mt-2">
              Patient data is stored locally in your office systems. Otto does not store PHI in the cloud.
            </p>
            <div className="mt-3 flex items-center gap-2 text-xs text-green-700 dark:text-green-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Local data storage only
            </div>
          </div>
```

with:

```tsx
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-5" data-testid="section-trust-copy">
            <p className="text-sm text-gray-700 dark:text-gray-300">
              Otto Portal handles licensing and billing only.
            </p>
          </div>
```

- [ ] **Step 2: Check for a now-unused `CheckCircle2` import**

Run: `grep -n "CheckCircle2" client/src/portal/pages/portal-auth.tsx` — if the only remaining hit is the import line, remove it from the import.

- [ ] **Step 3: Run the regression test**

Run: `npm run test:marketing-claims`
Expected: PASS — all 5 files clean.

- [ ] **Step 4: Commit**

```bash
git add client/src/portal/pages/portal-auth.tsx
git commit -m "fix(portal): drop local-storage claims from signup trust box"
```

### Task 3: Landing mock vocabulary + section numbering

**Files:**
- Modify: `client/src/portal/pages/portal-landing.tsx` (WorklistMock rows ~:572-577, LabAutomationMock ~:617 and ~:635-638, pricing eyebrow :363)

- [ ] **Step 1: Fix WorklistMock statuses to real vocabulary**

Replace the `rows` array in `WorklistMock`:

```tsx
  const rows = [
    { id: "A-2207", who: "Tray 4821", type: "Rush", status: "Lab Processing", tone: "indigo", days: "2d" },
    { id: "A-2206", who: "Tray 4820", type: "Standard", status: "Ready for Pickup", tone: "emerald", days: "—" },
    { id: "A-2204", who: "Tray 4815", type: "Warranty", status: "Delayed", tone: "danger", days: "7d" },
    { id: "A-2201", who: "Tray 4809", type: "Standard", status: "Lab Processing", tone: "indigo", days: "3d" },
    { id: "A-2198", who: "Tray 4802", type: "Rush", status: "Ready for Pickup", tone: "emerald", days: "—" },
  ];
```

- [ ] **Step 2: Fix LabAutomationMock lab + status**

Change the filename line to `<p className="truncate font-mono text-xs">essilor_order_4821.pdf</p>`, and in the created-job grid change `["Lab", "LabCorp Optical"]` → `["Lab", "Essilor"]` and `["Status", "At lab"]` → `["Status", "Lab Processing"]`.

- [ ] **Step 3: Close the numbering gap**

Line 363: `<SectionLabel n="05">Pricing</SectionLabel>` → `<SectionLabel n="04">Pricing</SectionLabel>`.

- [ ] **Step 4: Verify + commit**

Run: `npm run build` — expected: success. Grep check: `grep -nE "LabCorp|At lab|In the lab|n=\"05\"" client/src/portal/pages/portal-landing.tsx` — expected: no matches.

```bash
git add client/src/portal/pages/portal-landing.tsx
git commit -m "fix(landing): real product vocabulary in mocks; close section numbering gap"
```

### Task 4: Booking CTA prominence (founder-led funnel)

**Files:**
- Modify: `client/src/portal/pages/portal-landing.tsx` (final CTA ~:451-456, pricing card ~:397-408, import line)

- [ ] **Step 1: Make the final-CTA booking button co-primary**

Replace the final-CTA `BookDemoButton` (outline, transparent) with a filled twin of the trial button:

```tsx
                <BookDemoButton
                  size="lg"
                  label="Book a live demo"
                  className="bg-white px-10 font-semibold text-otto-indigo shadow-otto hover:bg-white/90"
                />
```

(drop the `variant="outline"` prop so it renders the default filled variant).

- [ ] **Step 2: Add a booking link under the pricing card button**

Import the URL: change the existing import to `import BookDemoButton, { BOOK_DEMO_URL } from "../components/book-demo-button";`

Immediately after the pricing card's `</Button>` (the `button-pricing-trial` one), add:

```tsx
                <p className="mt-4 text-xs text-otto-ink-muted">
                  Prefer a walkthrough first?{" "}
                  <a
                    href={BOOK_DEMO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-otto-indigo hover:underline"
                  >
                    Book a 30-minute live demo
                  </a>
                </p>
```

- [ ] **Step 3: Verify + commit**

`npm run build` passes; preview: pricing card shows the walkthrough link, final CTA shows two filled white buttons.

```bash
git add client/src/portal/pages/portal-landing.tsx
git commit -m "feat(landing): booking CTA co-primary in final CTA + pricing walkthrough link"
```

### Task 5: Copy dedupe + accuracy polish

**Files:**
- Modify: `client/src/portal/pages/portal-landing.tsx`

- [ ] **Step 1: Dedupe "Every feature included"**

Pricing subhead (line ~369): `Pay for the workstations you use. Every feature included, on every plan.` → `Pay for the workstations you use — no tiers, no add-on gates.`

- [ ] **Step 2: Dedupe "the same truth"**

Feature-01 `body` (line ~266): change the ending `— searchable, on every station, always the same truth.` → `— searchable from every station, updated the moment anyone touches it.`

- [ ] **Step 3: Fix the install claim**

Final CTA paragraph: `Install on one computer, open it on the rest, customize in five minutes.` → `Install on your main computer, connect the rest, customize in five minutes.`

- [ ] **Step 4: Drop the fabricated-looking star row**

In the testimonial section, delete the block:

```tsx
              <div className="mt-6 flex items-center justify-center gap-1">
                {[...Array(5)].map((_, j) => (
                  <Star key={j} className="h-4 w-4 fill-[#e6b03a] text-[#e6b03a]" />
                ))}
              </div>
```

and change the attribution `<p>` from `mt-4` to `mt-6`. Check `Star` is still used elsewhere (`grep -n "Star" client/src/portal/pages/portal-landing.tsx` — it is, in FeatureRow points); keep the import.

- [ ] **Step 5: Verify + commit**

`npm run build` passes; `npm run test:marketing-claims` passes.

```bash
git add client/src/portal/pages/portal-landing.tsx
git commit -m "polish(landing): dedupe repeated phrases, fix install claim, drop star row"
```

### Task 6: A11y + tracking-pixel scope

**Files:**
- Modify: `client/index.html`, `client/src/portal/pages/portal-landing.tsx`

- [ ] **Step 1: Re-enable pinch zoom**

`client/index.html:5` → `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`

- [ ] **Step 2: Gate the LinkedIn Insight Tag to marketing routes**

Replace the two LinkedIn `<script>` blocks and the `<noscript>` pixel (lines 17–34) with:

```html
    <script type="text/javascript">
      // Marketing-only analytics: never fire on patient tracking (/track/*)
      // or the authenticated app.
      (function () {
        var marketing = /^\/portal(\/(get-desktop(\/.*)?|signup|login))?\/?$/.test(location.pathname);
        if (!marketing) return;
        _linkedin_partner_id = "9426508";
        window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
        window._linkedin_data_partner_ids.push(_linkedin_partner_id);
        if (!window.lintrk) {
          window.lintrk = function (a, b) { window.lintrk.q.push([a, b]); };
          window.lintrk.q = [];
        }
        var s = document.getElementsByTagName("script")[0];
        var b = document.createElement("script");
        b.type = "text/javascript"; b.async = true;
        b.src = "https://snap.licdn.com/li.lms-analytics/insight.min.js";
        s.parentNode.insertBefore(b, s);
      })();
    </script>
```

(The `<noscript>` pixel is deleted — it cannot be route-gated and is exactly the leak on patient pages.)

- [ ] **Step 3: Hero video — accessible name + reduced motion**

In `PortalLanding`, add with the other hooks: `const reduceMotion = useReducedMotion();` (already imported from framer-motion).

Replace the `<video>...</video>` block (lines ~237–253) with:

```tsx
                  {reduceMotion ? (
                    <img
                      src={worklistPreview}
                      alt="Otto's shared optical worklist showing job statuses, tray numbers, and notes"
                      className="w-full"
                      data-testid="video-app-preview"
                    />
                  ) : (
                    <video
                      autoPlay
                      loop
                      muted
                      playsInline
                      preload="metadata"
                      poster={worklistPreview}
                      className="w-full"
                      aria-label="Otto's shared optical worklist showing job statuses, tray numbers, and notes"
                      data-testid="video-app-preview"
                    >
                      <source src="/demo-video.mp4" type="video/mp4" />
                    </video>
                  )}
```

- [ ] **Step 4: Verify + commit**

`npm run build` passes. Preview: on `/portal` the LinkedIn script fires; evaluate `window.lintrk` on a `/track`-style path — undefined.

```bash
git add client/index.html client/src/portal/pages/portal-landing.tsx
git commit -m "fix(landing): pinch-zoom, marketing-only LinkedIn tag, accessible hero video"
```

---

## Stream B — Cloud Run hardening (new branch `cloud-run-hardening` off `main`, separate PR)

### Task 7: Pool error handling + startup failure logging

**Files:**
- Modify: `server/db.ts`

- [ ] **Step 1: Add the error listener and fatal-startup logging**

Replace lines 27–28 of `server/db.ts`:

```ts
export const pool = await makePool().catch((err): never => {
  // A rejected top-level await here would otherwise die as an opaque
  // unhandled rejection before the server ever logs anything.
  console.error("[db] failed to create pool (check DATABASE_URL / Cloud SQL connector env):", err);
  process.exit(1);
});

// node-postgres emits 'error' on the Pool when an idle client's backend
// connection dies (Cloud SQL maintenance, failovers, recycling). Without a
// listener that event crashes the process.
pool.on("error", (err) => {
  console.error("[db] idle client error (connection will be replaced):", err.message);
});
// ponytail: pool init stays top-level-await (runs before listen()); lazy-init
// it behind a promise if Cloud Run startup-probe timeouts ever show up.

export const db = drizzle(pool, { schema });
```

- [ ] **Step 2: Verify**

Run: `npm run test:db-source` — expected PASS (source selection untouched). Run `npm run build` — expected success. Manual check: `DATABASE_URL=postgres://nobody@127.0.0.1:1/none npm start` (or `tsx server/index.ts`) exits with the `[db] failed to create pool` message on first query-less boot only if the pool constructor rejects — note: URL-mode `new Pool` does not connect eagerly, so this fatal path mainly guards connector mode; that is expected and fine.

- [ ] **Step 3: Commit**

```bash
git add server/db.ts
git commit -m "fix(db): pool error listener + fatal startup logging (Cloud SQL resilience)"
```

### Task 8: Graceful shutdown on SIGTERM

**Files:**
- Modify: `server/index.ts`

- [ ] **Step 1: Add the handler**

Add `import { pool } from "./db";` with the other imports, and after the `httpServer.listen(...)` call add:

```ts
  // Cloud Run sends SIGTERM with a ~10s grace period on every deploy and
  // scale-down. Default Node disposition is immediate exit, which aborts
  // in-flight requests and abandons pooled Cloud SQL connections.
  process.on("SIGTERM", () => {
    console.log("[shutdown] SIGTERM received — draining");
    httpServer.close(() => {
      pool.end().catch(() => {}).finally(() => process.exit(0));
    });
    // ponytail: force-exit before Cloud Run's 10s hard kill if a connection hangs
    setTimeout(() => process.exit(0), 8000).unref();
  });
```

- [ ] **Step 2: Verify**

`npm run build` passes. Manual: start the dev server, `kill -TERM <pid>`, expect the `[shutdown]` log and clean exit within 8s.

- [ ] **Step 3: Commit**

```bash
git add server/index.ts
git commit -m "feat(server): graceful SIGTERM drain for Cloud Run deploys"
```

### Task 9: Multi-stage Dockerfile + tooling alignment

**Files:**
- Modify: `Dockerfile`, `package.json`

- [ ] **Step 1: Multi-stage image (fixes the ineffective prune, adds non-root)**

Replace `Dockerfile` entirely:

```dockerfile
# Node 22: @google-cloud/cloud-sql-connector requires engines.node >=22, and the app is built/tested on Node 22.
# ponytail: pin to a sha256 digest in CI (docker inspect --format='{{index .RepoDigests 0}}' node:22-slim) for CVE-patchability
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build --chown=node:node /app/dist ./dist
USER node
# Cloud Run sets PORT (default 8080); server/index.ts reads process.env.PORT.
CMD ["node", "dist/index.js"]
```

(Layers are additive: the old single-stage `npm prune --omit=dev` masked files that still shipped in the `npm ci` layer — the image was larger, not smaller. The runtime stage never sees devDeps or source.)

- [ ] **Step 2: Align @types/node and add an aggregate test script**

`package.json`: change `"@types/node": "20.16.11"` → `"@types/node": "^22.15.0"`, run `npm install` to update the lockfile, and add:

```json
"test": "tsx --test server/db-source.test.ts server/sanitize-user.test.ts server/marketing-claims.test.ts",
```

(keep the DB-requiring `test:desktop-claims` separate). Note: `marketing-claims.test.ts` comes from Stream A — if Stream A hasn't merged yet when this lands, list only the two existing test files and extend after merge.

- [ ] **Step 3: Verify**

Run: `npm test` — expected PASS. Run `npm run check` (known pre-existing errors in notification-rules/people-modal/storage/background-jobs are acceptable; no NEW errors from the types bump). If Docker is available: `docker build -t otto-web-test .` succeeds and `docker image ls` shows a materially smaller image than the previous build.

- [ ] **Step 4: Commit**

```bash
git add Dockerfile package.json package-lock.json
git commit -m "build(docker): multi-stage image, non-root runtime; align @types/node; npm test aggregate"
```

---

## Deliberately Not Doing (YAGNI / needs founder input)

- **Real screenshots for the CSS mocks** (`WorklistMock`/`LabAutomationMock` carry a TODO) — needs founder-produced assets; vocabulary fix (Task 3) de-risks them meanwhile.
- **Named testimonial attribution** — needs the customer's permission; the star-row removal (Task 5) fixes the credibility issue.
- **Visible cloud-safe FAQ** — the FAQ section was deliberately cut in the trim; JSON-LD is removed rather than rebuilt.
- **Pricing model copy ("Host + 1 client workstation", tablet boards)** — accurate today; revisit when cloud pricing is decided.
- **Lazy pool init refactor** — noted as the upgrade path in Task 7's `ponytail:` comment; only needed if Cloud Run startup probes start timing out.
- **CI workflow** — `npm test` aggregate is the prerequisite; wiring GitHub Actions is its own decision.

## Verification Summary

- `npm run test:marketing-claims` — regression guard for retired positioning (Stream A).
- `npm run build` after every landing task; browser preview for CTA/visual tasks.
- `npm test` aggregate (Stream B) + manual SIGTERM check + docker build.
