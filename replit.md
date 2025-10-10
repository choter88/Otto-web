# Otto Tracker - Job Management System for Optometry Practices

## Overview

Otto Tracker is a comprehensive job/order management system designed for optometry practices. It enables optical practices to track glasses orders (contacts, prescriptions, sunglasses, etc.) through their complete lifecycle - from order creation to pickup/completion. The system provides role-based access control, real-time notifications, SMS/email integration, and analytics capabilities.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework & Tooling**
- React 18.3.1 with TypeScript for type safety
- Vite as the build tool and development server
- React Router (Wouter) for client-side routing
- Path aliases configured for clean imports (@/, @shared/, @assets/)

**UI Component System**
- Radix UI primitives for accessible, unstyled components
- Tailwind CSS for styling with CSS variables for theming
- Shadcn/ui component library (New York style variant)
- Custom color scheme with light/dark mode support

**State Management & Data Fetching**
- TanStack Query (React Query) v5 for server state management
- React Context API for auth state (AuthContext) and settings (SettingsContext)
- React Hook Form with Zod validation for all forms
- Custom query client with credential-based authentication

**Key Design Patterns**
- Protected routes that redirect unauthenticated users to /auth
- Centralized API request handling with error boundaries
- Optimistic updates for better UX (mutations invalidate related queries)
- Toast notifications for user feedback

### Backend Architecture

**Server Framework**
- Express.js server with TypeScript
- Session-based authentication using Passport.js (LocalStrategy)
- Password hashing with scrypt for security
- Session storage in PostgreSQL via connect-pg-simple

**API Design**
- RESTful API endpoints under /api/* namespace
- Authentication middleware protecting all routes
- Role-based authorization checks (owner, manager, staff, view_only, super_admin)
- Request/response logging for debugging

**Authentication Flow**
1. Users register/login via /api/login or /api/register
2. Passwords are hashed with scrypt and unique salts
3. Sessions stored in PostgreSQL with secure cookies
4. Passport.js serializes/deserializes user from session
5. Protected routes check req.isAuthenticated()

### Data Storage Architecture

**Database: PostgreSQL (via Neon Serverless)**
- Drizzle ORM for type-safe database queries
- WebSocket connection pooling for serverless environments
- Schema migrations managed via drizzle-kit

**Core Data Models**
- `users` - User accounts with role-based permissions linked to offices
- `offices` - Practice locations with customizable settings (JSON), enabled flag for admin control
- `jobs` - Active job/order records with status tracking
- `archived_jobs` - Historical job records (completed/cancelled)
- `job_comments` - Threaded comments on jobs
- `job_status_history` - Audit trail for status changes
- `notification_rules` - Configurable overdue alerts per office
- `notifications` - In-app notifications with type, read status, and metadata
- `admin_audit_logs` - Platform-wide admin action audit trail
- `sms_opt_ins` - Patient SMS consent management
- `sms_logs` - SMS delivery tracking

**Schema Design Principles**
- UUID primary keys for all tables
- Timestamps (createdAt, updatedAt) for audit trails
- JSONB columns for flexible/custom data (office settings, custom fields)
- Foreign key relationships with proper cascading
- Enums for fixed value sets (user roles, job statuses, job types)

**Status Workflow**
Jobs progress through: `job_created` → `ordered` → `in_progress` → `quality_check` → `ready_for_pickup` → `completed` or `cancelled`

### External Dependencies

**SMS Integration: Twilio**
- Connected via Replit Connectors API
- Credentials fetched dynamically from Replit environment
- SMS sending for job notifications and reminders
- Opt-in/opt-out consent tracking with sms_opt_ins table
- Delivery logs stored in sms_logs table

**Email Integration: Not Yet Configured**
- User dismissed Resend integration setup
- Options for future implementation:
  1. Use Resend/SendGrid with API keys stored as secrets
  2. Use Replit's built-in email connectors (user must authorize)
  3. Implement email via SMTP with credentials
- Note: Email notifications are planned but not yet implemented

**Database: Neon PostgreSQL**
- Serverless PostgreSQL with connection pooling
- WebSocket support for long-running connections
- Environment variable: DATABASE_URL

**Session Management**
- PostgreSQL session store (connect-pg-simple)
- Session secret from environment: SESSION_SECRET
- Trust proxy enabled for deployment environments

**Development Tools**
- Replit-specific plugins for error overlay, cartographer, and dev banner
- TypeScript with strict mode enabled
- ESM modules throughout the codebase

### Security Considerations

**Authentication Security**
- Scrypt password hashing with random salts
- Timing-safe password comparison to prevent timing attacks
- Session-based auth with secure cookies
- Trust proxy configuration for correct IP detection

**Authorization Model**
- Role hierarchy: super_admin > owner > manager > staff > view_only
- Office-scoped data access (users can only see their office's jobs)
- Owner/manager roles for administrative functions
- Super admin role for platform-wide access

**Data Validation**
- Zod schemas for runtime validation on all inputs
- Drizzle-zod integration for type-safe schema validation
- Form validation on client before API submission
- Server-side validation on all mutations

### Real-Time Features

**WebSocket Integration**
- WebSocket server integrated with Express for real-time updates
- Dedicated path `/notifications-ws` to avoid Vite HMR conflicts
- Session-based authentication for WebSocket connections
- Multi-tab support with auto-reconnect functionality
- Real-time notification delivery to connected users

**Notification System**
- 4 notification types: status_change, comment, overdue, mention
- In-app notification bell with unread badge
- WebSocket push notifications for instant delivery
- Mark as read, mark all as read functionality
- Notifications link to related jobs for quick navigation
- Query invalidation for real-time UI updates using hierarchical React Query keys

**Notification Flow**
1. Event occurs (job status change, new comment, overdue job)
2. Notification service creates notification record
3. WebSocket broadcasts to affected user(s)
4. Client invalidates queries to fetch updated data
5. UI updates with new notification badge and list

### Admin Portal

**Super Admin Features**
- Platform-wide statistics dashboard (total offices, users, jobs)
- Office management: view all offices, enable/disable offices
- User drill-down: view users per office with role information
- Admin audit logging for compliance tracking
- Role-based route protection via RoleProtectedRoute component

**Admin Security**
- Super admin role required for all /api/admin/* endpoints
- requireAdmin middleware checks user role
- Audit logs track all admin actions (view, update, disable)
- Office ownership verification for admin operations

**Admin API Endpoints**
- GET /api/admin/stats - Platform-wide statistics
- GET /api/admin/offices - All offices with user counts
- GET /api/admin/offices/:id/users - Office user details
- PATCH /api/admin/offices/:id/status - Enable/disable office
- POST /api/admin/audit - Create audit log entries

### Analytics Dashboard

**Metrics & KPIs**
- Active Jobs count with period comparison
- Completion Rate percentage
- Average Completion Time in days
- Jobs Completed count with trend indicator

**Visualizations**
- Status Distribution pie chart (job counts by status)
- Job Type Breakdown bar chart (jobs by type)
- Completion Trends line chart (jobs completed over time)

**Filtering**
- Date range selection (Today, Week, Month, Quarter, Year, All Time, Custom)
- Job type filtering (All Types, Glasses, Contacts, etc.)
- Server-side aggregation for performance

**Analytics API**
- GET /api/analytics/metrics - KPI calculations with period comparison
- GET /api/analytics/status-distribution - Job counts by status
- GET /api/analytics/job-type-breakdown - Jobs by type
- GET /api/analytics/completion-trends - Daily completion counts

### Custom Columns System

**Overview**
- User-defined fields can be added to jobs per office
- Supports 4 field types: text, number, date, checkbox
- Configurable via Settings modal (gear icon in dashboard header)
- Values displayed, filterable, and sortable in JobsTable

**Architecture**
- Custom columns stored in `offices.settings.customColumns` as JSONB array
- Column values stored in `jobs.customColumnValues` as JSONB object
- Type-aware sorting (number, date, boolean conversion)
- Dynamic form inputs in JobDialog based on column type

**Features**
- Add/edit/delete custom columns in Settings modal
- Default values for new columns
- Filter jobs by custom column values in JobsTable
- Proper type-aware sorting (numbers, dates, checkboxes, text)
- State synchronization in JobDialog when switching between jobs

### Scheduled Background Jobs

**Overdue Detection Job** (runs daily at midnight)
- Scans all enabled notification rules
- Identifies jobs exceeding maxDays threshold in current status
- Creates in-app notifications for specified users/roles
- Sends SMS notifications when enabled with template variable substitution:
  * {job_type} - Type of job (glasses, contacts, etc.)
  * {status} - Current job status
  * {days} - Number of days overdue
  * {office_phone} - Office contact number
- Logs SMS delivery to sms_logs table
- Uses JavaScript role filtering for JSONB compatibility

**Analytics Aggregation Job** (runs daily at 1 AM)
- Aggregates job metrics per office:
  * Total jobs created today
  * Jobs by status distribution
  * Jobs by type distribution  
  * Average completion time (created to completed)
- Inserts daily records into job_analytics table
- Calculates platform-wide metrics for super admin:
  * Total offices count
  * Active offices count
  * Total users across all offices
  * Total jobs across all offices
- Inserts daily records into platform_analytics table
- Uses proper date range bounds (gte + lt) to prevent duplicate counting
- Uses originalCreatedAt for archived jobs to maintain accuracy

**Background Jobs Schema**
- `job_analytics` - Per-office daily metrics (officeId, date, totals, distributions, avgCompletionTime)
- `platform_analytics` - Platform-wide daily metrics (date, totalOffices, activeOffices, totalUsers, totalJobs)

**Implementation**
- Uses node-cron for scheduling
- Background jobs start automatically on server boot
- Comprehensive error logging for debugging
- Located in server/background-jobs.ts

### Recent Changes (October 10, 2025)

1. **Custom Columns System** (NEW)
   - Full custom fields implementation with UI in Settings modal
   - Dynamic JobDialog form inputs based on column type
   - JobsTable display with filtering and type-aware sorting
   - Fixed state sync bug (customColumnValues reset on job change)
   - Fixed sorting bug (proper number/date/checkbox normalization)
   - E2E tested and verified working

2. **Scheduled Background Jobs** (NEW)
   - Overdue detection job (midnight) - scans notification rules and triggers alerts
   - Analytics aggregation job (1 AM) - daily rollups to analytics tables
   - Fixed JSONB role query bug (switched to JavaScript filtering)
   - Fixed analytics date range bug (added upper bound constraint)
   - Uses originalCreatedAt for archived jobs accuracy

3. **Notification System Complete**
   - Fixed query key hierarchical structure for proper cache invalidation
   - WebSocket real-time delivery with session authentication
   - Notification bell UI with mark as read, mark all as read
   - 4 notification types fully integrated with job/comment events

4. **Admin Portal Enhancements**
   - Added office enable/disable functionality
   - Created admin audit logs for compliance
   - Implemented role-based route protection
   - Added platform-wide statistics and user management

5. **Analytics Dashboard**
   - Server-side metric aggregation with date range filtering
   - Interactive charts with Recharts library
   - KPI cards with period comparison and trend indicators
   - Job type filtering across all visualizations

6. **Bug Fixes**
   - Fixed archive endpoint (POST /api/jobs/:id/archive)
   - Aligned avgCompletionTime field name in analytics
   - Fixed Active Jobs metric to exclude archived jobs
   - Resolved notification query invalidation issues
   - Fixed WebSocket path conflicts by using `/notifications-ws` path
   - Separated notification WebSocket from Vite HMR to prevent frame errors
   - Fixed session persistence issue by adding cookie configuration (httpOnly, sameSite: lax, 7-day maxAge)

### Future Enhancements

**Admin Security Features** (PRD specified, tables designed but not yet implemented)
- Two-factor authentication (2FA/TOTP) for admin accounts with QR codes and backup codes
- IP Whitelisting for super admin access with audit trail
- Enhanced access control and security logging

**Email Notifications**
- Email integration not yet configured (user previously dismissed Resend setup)
- Options: Resend/SendGrid with API keys, Replit email connectors, or SMTP
- Would complement existing SMS notification system