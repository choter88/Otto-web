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
- **Core Data Models**: `users`, `offices`, `jobs`, `archived_jobs`, `job_comments`, `job_status_history`, `notification_rules`, `notifications`, `admin_audit_logs`, `sms_opt_ins`, `sms_logs`, `job_flags`, `phi_access_logs`.
- **Schema Design Principles**: UUID primary keys, timestamps, JSONB for flexible data, foreign key relationships, and varchar for extensible value sets (job_type and status).
- **Status Workflow**: Jobs progress through defined states from `job_created` to `completed` or `cancelled`, with `Job Created` always first and `Completed` always last.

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
- **Purpose**: A separate licensing portal for the Otto desktop application, handling activation codes and check-ins without PHI data.
- **Security**: Host tokens are hashed, constant-time comparison, token rotation, and rate limiting on licensing endpoints.

## External Dependencies
- **SMS Integration**: Twilio (via Replit Connectors API) for job notifications and reminders.
- **Database**: Neon PostgreSQL (serverless with connection pooling).
- **Session Management**: PostgreSQL session store (`connect-pg-simple`).
- **AI Integration**: OpenAI (via Replit AI Integrations) for AI-generated job summaries.