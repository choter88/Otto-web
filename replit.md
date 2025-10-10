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
- `offices` - Practice locations with customizable settings (JSON)
- `jobs` - Active job/order records with status tracking
- `archived_jobs` - Historical job records (completed/cancelled)
- `job_comments` - Threaded comments on jobs
- `job_status_history` - Audit trail for status changes
- `notification_rules` - Configurable overdue alerts per office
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