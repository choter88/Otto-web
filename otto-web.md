# Otto Web — Portal & Job Management Platform

## What This App Is

Otto is a dental/optical lab job tracking platform with two user-facing surfaces:

1. **Main App** (`/`) — Job management dashboard for office staff (HIPAA-compliant). Users create, track, and manage patient orders through a status lifecycle.
2. **Portal** (`/portal/`) — License and subscription management for practice owners. Handles signup, Stripe billing, desktop app pairing, and office administration.

A **desktop app** (separate repo) connects to the portal for activation and license check-ins, then provides a local server for the main app's desktop experience.

## Architecture Overview

```
Portal (React)                    Desktop App (Electron)
    |                                    |
    |  /portal/api/*                     |  /portal/api/desktop/*
    v                                    |  /license/v1/*
+------------------------------------------+
|          Express Server (port 5000)      |
|  Session auth (portal) | Host tokens    |
|  Stripe webhooks | License enforcement  |
+------------------------------------------+
    |
    v
  PostgreSQL (Neon serverless / Replit DB)
```

## Tech Stack

- **Runtime:** Node.js, ESM modules
- **Server:** Express + TypeScript
- **Client:** React + Vite + Tailwind CSS + shadcn/ui (Radix primitives)
- **ORM:** Drizzle ORM (PostgreSQL)
- **Database:** Neon serverless PostgreSQL (or Replit's PostgreSQL)
- **Payments:** Stripe (subscriptions, checkout, billing portal)
- **Routing:** Wouter (client-side)
- **State:** TanStack Query (React Query)
- **SMS:** Twilio

## Build & Run

```bash
npm run dev          # Development: tsx + Vite HMR (port 5000)
npm run build        # Production: vite build + esbuild server → dist/
npm start            # Production: node dist/index.js
npm run db:push      # Apply Drizzle schema to database
npm run check        # TypeScript type-check
```

Build output: `dist/public/` (client), `dist/index.js` (server bundle).

## Project Structure

```
server/
  index.ts              # Entry point — middleware, route mounting, server start
  db.ts                 # Drizzle + Neon pool setup
  auth.ts               # Main app auth (Passport.js, scrypt, sessions)
  routes.ts             # Main app API routes (/api/*)
  storage.ts            # Database query layer (CRUD operations)
  background-jobs.ts    # Cron: overdue detection, analytics, grace period enforcement
  rate-limit.ts         # DB-backed rate limiter
  vite.ts               # Vite dev middleware / static serving
  portal/
    index.ts            # Portal route mounting (order matters — webhooks first)
    auth.ts             # Portal auth: signup, login, desktop tokens, access requests
    billing.ts          # Stripe: checkout, webhooks, subscription sync, grace periods
    desktop.ts          # Desktop claim flows: issue, verify, consume, issue-and-consume
    licensing.ts        # Host activation, check-in, invite codes (hostToken auth)
    offices.ts          # Portal office management
    invite-codes.ts     # Invite code generation and validation

client/src/
  App.tsx               # Root router — splits /portal/* vs main app
  portal/
    portal-app.tsx      # Portal router + license gate (blocks DISABLED offices)
    pages/              # Portal pages (billing, dashboard, setup, landing)
    hooks/              # Portal auth context
  pages/                # Main app pages (dashboard, admin)
  components/           # Shared UI components (shadcn/ui based)
  hooks/                # Main app hooks (auth, mobile, toast)

shared/
  schema.ts             # ALL Drizzle table definitions, enums, Zod schemas

migrations/             # Sequential SQL migration files (0002–0010)
```

## Database Schema — Two Worlds

**Main App (PHI-sensitive):** `users`, `offices`, `jobs`, `archivedJobs`, `jobComments`, `jobFlags`, `jobStatusHistory`, `notifications`, `smsOptIns`, `smsLogs`, `phiAccessLogs`, `adminAuditLogs`

**Portal (licensing/billing):** `portalUsers`, `portalOffices`, `portalOfficeAdmins`, `portalHosts`, `portalDesktopClaims`, `portalActivationCodes`, `portalAuditEvents`, `portalInviteCodes`, `portalAccessRequests`, `stripeWebhookEvents`, `rateLimitLog`

All table definitions are in `shared/schema.ts`.

## Authentication — Three Separate Systems

| System | Who | Mechanism | Timeout |
|--------|-----|-----------|---------|
| Main app | Office staff | Passport.js session (`connect.sid`) | 15 min (HIPAA) |
| Portal | Practice owners | Express session (`portal.sid`, cookie path `/portal`) | 24 hours |
| Desktop | Desktop app | Host token (48 random bytes, SHA256 hashed, constant-time compare) | 7-day check-in |

**Desktop activation flow:**
1. User enters portal credentials in desktop app
2. Desktop calls `POST /portal/api/auth/desktop-token` → gets Bearer token + offices list
3. Desktop calls `POST /portal/api/desktop/claims/issue-and-consume` → creates `portalHosts` row, returns `hostToken`
4. Desktop stores `hostToken` locally, uses it for `POST /license/v1/checkin` every 7 days

**Idempotency note:** `issue-and-consume` is owner-authenticated. If the same office already has an active host, the endpoint auto-deactivates the stale host and creates a new one (handles crash-before-persist scenarios).

## Stripe Integration

**Environment-aware keys** (in `billing.ts`):
- Production (`REPLIT_DEPLOYMENT=1`): uses `*_LIVE` env vars
- Development: uses `*_TEST` env vars

**Webhook handler** (`POST /portal/api/webhooks/stripe`):
- Must receive raw body for signature verification (`req.rawBody`)
- Idempotent: deduplicates by Stripe event ID via `stripeWebhookEvents` table
- Handles: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_succeeded`, `invoice.payment_failed`

**Subscription status → office status mapping** (in `syncLicenseStatusFromSubscription`):

| Stripe Status | Office Status | Effect |
|---------------|---------------|--------|
| `trialing` | `ACTIVE` | Full access |
| `active` | `ACTIVE` | Full access |
| `past_due` (< 7 days) | `GRACE` | Works, warning shown |
| `past_due` (> 7 days) | `DISABLED` | Blocked |
| `canceled` / `unpaid` | `DISABLED` | Blocked |

Grace period tracked via `pastDueAt` column. Enforced at: webhook sync, check-in (lazy), daily cron (safety net at 00:30 UTC).

## Route Mounting Order (Critical)

In `server/portal/index.ts`, the Stripe webhook route is mounted **before** the JSON body parser because Stripe signature verification requires the raw request body. The `express.json()` middleware captures raw bytes via a `verify` callback that stores them as `req.rawBody`.

## Key API Endpoints

**Portal auth:** `POST /portal/api/auth/signup-and-checkout`, `POST /portal/api/auth/login`, `POST /portal/api/auth/desktop-token`

**Desktop activation:** `POST /portal/api/desktop/claims/issue-and-consume` (Bearer token auth)

**Licensing:** `POST /license/v1/checkin` (hostToken in body), `POST /license/v1/activate` (activation code)

**Billing:** `POST /portal/api/billing/create-checkout-session`, `POST /portal/api/billing/create-portal-session`

**Jobs:** `GET/POST /api/jobs`, `PUT /api/jobs/:id`, `POST /api/jobs/:id/archive`

## Environment Variables

**Required:**
- `DATABASE_URL` — PostgreSQL connection string
- `SESSION_SECRET` — Session encryption key

**Stripe (env-aware, live vs test):**
- `STRIPE_SECRET_KEY_LIVE` / `STRIPE_SECRET_KEY_TEST`
- `STRIPE_PRICE_ID_LIVE` / `STRIPE_PRICE_ID_TEST`
- `STRIPE_WEBHOOK_SECRET_LIVE` / `STRIPE_WEBHOOK_SECRET_TEST`
- `REPLIT_DEPLOYMENT` — `"1"` in production (selects live keys)

**Optional:**
- `OPENAI_API_KEY` — AI job summaries
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` — SMS notifications
- `PORTAL_APPROVER_EMAILS` — Comma-separated emails that can approve portal access requests
- `PORT` (default 5000), `HOST` (default 0.0.0.0)

## Background Jobs (Cron)

| Schedule | Job | File |
|----------|-----|------|
| 00:00 UTC | Overdue job detection + SMS alerts | `background-jobs.ts` |
| 00:30 UTC | Grace period enforcement + webhook event pruning | `background-jobs.ts` |
| 01:00 UTC | Analytics aggregation (per-office + platform) | `background-jobs.ts` |

## HIPAA Compliance Notes

- 15-minute session timeout (rolling) for main app
- PHI access logged to `phiAccessLogs`
- Error logs redact sensitive fields (passwords, tokens, API keys, SSNs)
- Password requirements: 12+ chars, uppercase, lowercase, number, special character
