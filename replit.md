# Otto Tracker - Job Management System for Optometry Practices

## Overview
Otto Tracker is a comprehensive job/order management system for optometry practices, designed to track glasses orders (contacts, prescriptions, sunglasses, etc.) through their complete lifecycle. Key capabilities include role-based access control, real-time notifications, SMS/email integration, and analytics. The system aims to streamline job management from creation to completion or pickup, offering a robust solution for managing optometry workflows and potentially expanding into a broader market for specialized order tracking.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework & Tooling**: React 18.3.1 with TypeScript, Vite, React Router (Wouter), and path aliases.
- **UI Component System**: Radix UI primitives, Tailwind CSS with CSS variables for theming, and Shadcn/ui (New York variant) with a custom high-contrast color scheme and light/dark mode.
- **State Management & Data Fetching**: TanStack Query v5 for server state, React Context API for authentication and settings, and React Hook Form with Zod validation.
- **Design Patterns**: Protected routes, centralized API handling with error boundaries, optimistic updates, and toast notifications.
- **UI/UX Decisions**: Jobs table search filters by patient name (first initial + last name) or tray number; destination badges display colored backgrounds and proper labels; edit job modal pre-populates fields; comment indicators show count badges; invite functionality provides a copyable link; column sorting is implemented for key fields; "Important Jobs" is the default landing page with AI-generated summaries; job identifier mode (patient name or tray number) is configurable per office.
- **Portal Public Pages**: A public-facing landing page at `/portal` includes trust-focused messaging, feature cards, and auth-aware navigation, using `wouter` for internal routing.

### Backend Architecture
- **Server Framework**: Express.js with TypeScript, Passport.js for session-based authentication, scrypt for password hashing, and connect-pg-simple for session storage.
- **API Design**: RESTful API endpoints with authentication middleware and role-based authorization (owner, manager, staff, view_only, super_admin).
- **Core Functionality**: Supports custom job types, statuses, and destinations (removed hardcoded enum validation); includes endpoints for flagging jobs as important and generating AI summaries; implements export data feature for desktop-compatible migration snapshots (otto-snapshot format v1); handles duplicate tray number prevention.

### Data Storage Architecture
- **Database**: PostgreSQL (via Neon Serverless) with Drizzle ORM for type-safe queries and drizzle-kit for migrations.
- **Core App Data Models**: `users`, `offices`, `jobs`, `archived_jobs`, `job_comments`, `comment_reads`, `job_status_history`, `notification_rules`, `notifications`, `admin_audit_logs`, `sms_opt_ins`, `sms_logs`, `job_flags`, `phi_access_logs`, `job_analytics`, `platform_analytics`, `invitations`, `join_requests`, `tracking_links`, `tracking_link_events`, `tracking_link_jobs`.
- **Portal Data Models**:
  - `portal_users` — portal accounts; fields: `email`, `password_hash`, `first_name`, `last_name`, `email_verified_at`, `email_verification_token_hash/expires_at`, `password_reset_token_hash/expires_at`, `first_trial_at` (set once to prevent trial-reset exploit)
  - `portal_offices` — licensed offices; billing fields: `subscription_status`, `trial_ends_at`, `stripe_customer_id`, `stripe_subscription_id`, `card_expiry_notified_at`, `last_past_due_notified_stage` (dunning dedup); seat fields: `client_slots` (default 1), `tablet_slots` (default 0), `tablet_addon_enabled`; `tracking_label_choices` (JSONB, per-status synonym choice map, default `{}`)
  - `portal_office_admins` — many-to-many join with `role` (owner/admin)
  - `portal_activation_codes` — desktop app activation tokens (hashed)
  - `portal_client_recoveries` — per-office client re-auth tokens (SHA-256 hashed); issued by the Host, single-use, support optional device label
  - `portal_hosts` — registered desktop host machines; tracks `peak_client_count`, `peak_tablet_count` via `portal_office_daily_activity`
  - `portal_desktop_claims` — claim records linking activation codes to hosts
  - `portal_audit_events` — office-scoped audit log for licensing/billing actions
  - `portal_invite_codes` — office invite links with expiry and use limits
  - `portal_access_requests` — pre-launch waitlist/access requests
  - `portal_feedback` — in-app feedback submissions
  - `portal_office_daily_activity` — daily aggregated usage per office/host: `action_counts` (JSONB), `active_user_count`, `session_count`, `peak_client_count`, `peak_tablet_count`; unique index on (office_id, date)
  - `portal_office_raw_events` — raw behavioral events from desktop clients; `user_id_hash` (SHA-256, not raw ID) for privacy; `source` varchar(10) default `'app'` distinguishes desktop vs tablet activity; indexed on (office_id, occurred_at), (office_id, event_type), and (office_id, source, occurred_at); 30-day retention intended
  - `stripe_webhook_events` — idempotency log for Stripe webhook processing
  - `portal_idempotency_cache` — general-purpose idempotency cache for licensing endpoints
  - `rate_limit_log` — IP-based rate limiting records for portal API endpoints
- **Schema Design Principles**: UUID primary keys, timestamps, JSONB for flexible data, foreign key relationships with CASCADE deletes, and varchar for extensible value sets.
- **Status Workflow**: Jobs progress through defined states from `job_created` to `completed` or `cancelled`, with `Job Created` always first and `Completed` always last.
- **Migration Files**: 29 migration SQL files in `/migrations/` (0002–0029); schema is the source of truth — use `npx drizzle-kit push --force` to sync. `drizzle-kit check` has known false-positive "Everything's fine" responses; always verify by checking DB directly after push. Note: drizzle-kit push may prompt interactively when tables are created/dropped — apply migration SQL directly via `psql "$DATABASE_URL"` to avoid this.

### Real-Time Features
- **WebSocket Integration**: Express-integrated WebSocket server for real-time updates with session-based authentication.
- **Notification System**: Supports status change, comment, overdue, and mention notification types (currently disabled for cost optimization).

### Admin Portal
- **Super Admin Features**: Platform statistics, office and user management, and admin audit logging.
- **Security**: Super admin role required for `/api/admin/*` endpoints with `requireAdmin` middleware.

### Analytics Dashboard
- **Metrics & KPIs**: Active Jobs, Completion Rate, Average Completion Time, and Jobs Completed.
- **Visualizations**: Status Distribution pie chart, Job Type Breakdown bar chart, and Completion Trends line chart.
- **Filtering**: Date range and job type filtering with server-side aggregation.

### Custom Columns System
- Enables user-defined fields (text, number, date, checkbox) for jobs per office, configurable via settings, displayed, filterable, and sortable in the JobsTable.

### Security Considerations
- **Authentication Security**: Scrypt password hashing, timing-safe comparison, and secure session-based cookies.
- **Authorization Model**: Role hierarchy with office-scoped data access.
- **Data Validation**: Zod schemas for runtime validation on all inputs, client-side and server-side validation.
- **HIPAA Compliance Features**: PHI access audit logging, 15-minute inactivity session timeout with rolling sessions, and strict password complexity requirements (minimum 12 characters, uppercase, lowercase, number, special character).
- **Security Fixes**: Implemented `queryClient.clear()` in auth mutations to prevent cross-session data leakage from React Query cache.

### Email Integration (Resend)
- **Provider**: Resend via Replit Connector (connection ID: conn_resend_01K96HM2HNWJV4HM136CJ6SEMM)
- **Email service**: `server/portal/email.ts` — uses `RESEND_API_KEY` secret directly (Replit connector API key was invalid); sender address from `RESEND_FROM_EMAIL` env var or defaults to `noreply@ottojobtracker.com`
- **Emails sent**:
  1. **Verification email** — on every portal signup (`/signup` and `/signup-and-checkout`); 24-hour expiry token stored as SHA-256 hash
  2. **Subscription confirmation** — on `checkout.session.completed` Stripe webhook; includes trial end date or amount charged
  3. **Recurring payment receipt** — on `invoice.payment_succeeded` webhook only when `billing_reason === "subscription_cycle"` to avoid duplicate emails with the subscription confirmation
- **Verification flow**:
  - `POST /portal/api/auth/verify-email` — verifies token, marks `email_verified_at` in DB
  - `POST /portal/api/auth/resend-verification` — regenerates and resends verification email (requires session)
  - Session endpoint returns `emailVerified: boolean`
  - Frontend: amber banner shown until verified with one-click resend; `/portal/verify-email?token=...` page handles the click-through
  - Soft enforcement — users can still use the portal unverified (banner is dismissable)

### Cost Optimization
- Notification system (WebSockets, background scheduled jobs) is currently disabled to reduce compute credits usage.

### Error Logging
- File-based error logging to `/tmp/error_log.json` captures 4xx/5xx API responses, sanitizes request bodies, and rotates logs to keep the last 1000 entries.

### Otto Portal (Licensing & Office Management)
- **Purpose**: A separate licensing portal for the Otto desktop application, handling subscriptions, activation codes, and host check-ins. No PHI data — all patient data stays on the desktop app.
- **Portal Routes**: All under `/portal/*` (frontend) and `/portal/api/*` (backend).
- **Auth**: Separate `portal_users` table; session-based with Passport; email verification flow with 24-hour tokens.
- **Billing**: Stripe subscriptions; `portal_offices.subscription_status` tracks `trialing` / `active` / `past_due` / `canceled`; `first_trial_at` on `portal_users` prevents trial-reset exploit (set once, never overwritten).
- **Seat-Based Pricing**: `client_slots` (workstations) and `tablet_slots` (tablet add-on) on `portal_offices`; usage tracked in `portal_office_daily_activity` with `peak_client_count` / `peak_tablet_count`.
- **Usage Analytics**: `portal_office_raw_events` stores raw desktop behavioral events with privacy-hashed user IDs (SHA-256) and a `source` field (`'app'` or `'tablet'`) for breaking out device type; intended 30-day retention. `portal_office_daily_activity` stores daily aggregated summaries per office/host.
- **Audit Event Types** (enum `portal_audit_event_type`): `claim_code_created`, `claim_code_verified`, `claim_code_validated`, `claim_code_consumed`, `claim_code_expired`, `host_replaced_started`, `host_replaced_completed`, `host_activated`, `trial_extended`.
- **Security**: Host tokens are hashed with constant-time comparison, token rotation on each check-in, and rate limiting on all licensing endpoints (`rate_limit_log`).

## External Dependencies
- **SMS Integration**: Twilio (via Replit Connectors API) for job notifications and reminders.
- **Database**: Neon PostgreSQL (serverless with connection pooling).
- **Session Management**: PostgreSQL session store (`connect-pg-simple`).
- **AI Integration**: OpenAI (via Replit AI Integrations) for AI-generated job summaries.