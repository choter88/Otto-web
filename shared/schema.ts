import { sql, relations } from "drizzle-orm";
import { pgTable, varchar, text, timestamp, boolean, jsonb, integer, uuid, pgEnum, foreignKey, serial, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Enums
export const userRoleEnum = pgEnum("user_role", ["owner", "manager", "staff", "view_only", "super_admin"]);
export const jobStatusEnum = pgEnum("job_status", ["job_created", "ordered", "in_progress", "quality_check", "ready_for_pickup", "completed", "cancelled"]);
export const jobTypeEnum = pgEnum("job_type", ["contacts", "glasses", "sunglasses", "prescription"]);
export const notificationTypeEnum = pgEnum("notification_type", ["status_change", "comment", "overdue_alert", "team_update"]);
export const portalClaimStatusEnum = pgEnum("portal_claim_status", ["issued", "consumed", "expired", "revoked"]);
export const portalClaimPurposeEnum = pgEnum("portal_claim_purpose", ["host_setup", "host_replace"]);
export const portalAuditEventTypeEnum = pgEnum("portal_audit_event_type", [
  "claim_code_created",
  "claim_code_verified",
  "claim_code_validated",
  "claim_code_consumed",
  "claim_code_expired",
  "host_replaced_started",
  "host_replaced_completed",
  "host_activated",
  "trial_extended",
]);

// Users table
export const users = pgTable("users", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email", { length: 255 }).notNull().unique(),
  password: text("password").notNull(),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }).notNull(),
  role: userRoleEnum("role").default("staff").notNull(),
  officeId: uuid("office_id").references(() => offices.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Offices table
export const offices = pgTable("offices", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 255 }).notNull(),
  address: text("address"),
  phone: varchar("phone", { length: 20 }),
  email: varchar("email", { length: 255 }),
  enabled: boolean("enabled").default(true).notNull(),
  settings: jsonb("settings").default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Jobs table
export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  orderId: varchar("order_id", { length: 50 }).notNull().unique(),
  patientFirstInitial: varchar("patient_first_initial", { length: 1 }).notNull(),
  patientLastName: varchar("patient_last_name", { length: 100 }).notNull(),
  trayNumber: varchar("tray_number", { length: 50 }),
  phone: varchar("phone", { length: 20 }),
  jobType: varchar("job_type", { length: 50 }).notNull(),
  status: varchar("status", { length: 50 }).default("job_created").notNull(),
  orderDestination: varchar("order_destination", { length: 255 }).notNull(),
  officeId: uuid("office_id").references(() => offices.id).notNull(),
  createdBy: uuid("created_by").references(() => users.id),
  statusChangedAt: timestamp("status_changed_at").defaultNow().notNull(),
  customColumnValues: jsonb("custom_column_values").default({}).notNull(),
  isRedoJob: boolean("is_redo_job").default(false).notNull(),
  originalJobId: uuid("original_job_id"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  originalJobFk: foreignKey({
    columns: [table.originalJobId],
    foreignColumns: [table.id]
  }).onDelete('set null')
}));

// Archived jobs table
export const archivedJobs = pgTable("archived_jobs", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  orderId: varchar("order_id", { length: 50 }).notNull(),
  patientFirstInitial: varchar("patient_first_initial", { length: 1 }).notNull(),
  patientLastName: varchar("patient_last_name", { length: 100 }).notNull(),
  trayNumber: varchar("tray_number", { length: 50 }),
  phone: varchar("phone", { length: 20 }),
  jobType: varchar("job_type", { length: 50 }).notNull(),
  finalStatus: varchar("final_status", { length: 50 }).notNull(),
  previousStatus: varchar("previous_status", { length: 50 }),
  orderDestination: varchar("order_destination", { length: 255 }).notNull(),
  officeId: uuid("office_id").references(() => offices.id).notNull(),
  createdBy: uuid("created_by").references(() => users.id),
  originalCreatedAt: timestamp("original_created_at").notNull(),
  archivedAt: timestamp("archived_at").defaultNow().notNull(),
  customColumnValues: jsonb("custom_column_values").default({}).notNull(),
  isRedoJob: boolean("is_redo_job").default(false).notNull(),
  originalJobId: uuid("original_job_id"),
  notes: text("notes"),
});

// Join requests table
export const joinRequests = pgTable("join_requests", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  requesterId: uuid("requester_id").references(() => users.id).notNull(),
  officeId: uuid("office_id").references(() => offices.id).notNull(),
  message: text("message"),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Invitations table
export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email", { length: 255 }).notNull(),
  role: userRoleEnum("role").notNull(),
  officeId: uuid("office_id").references(() => offices.id).notNull(),
  invitedBy: uuid("invited_by").references(() => users.id).notNull(),
  token: varchar("token", { length: 255 }).notNull().unique(),
  message: text("message"),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Job comments table
export const jobComments = pgTable("job_comments", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  jobId: uuid("job_id").references(() => jobs.id, { onDelete: 'cascade' }).notNull(),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  content: text("content").notNull(),
  isOverdueComment: boolean("is_overdue_comment").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Comment reads table
export const commentReads = pgTable("comment_reads", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid("user_id").references(() => users.id).notNull(),
  jobId: uuid("job_id").references(() => jobs.id, { onDelete: 'cascade' }).notNull(),
  lastReadAt: timestamp("last_read_at").defaultNow().notNull(),
});

// Job flags table (for marking jobs as important)
export const jobFlags = pgTable("job_flags", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid("user_id").references(() => users.id).notNull(),
  jobId: uuid("job_id").references(() => jobs.id, { onDelete: 'cascade' }).notNull(),
  summary: text("summary"),
  summaryGeneratedAt: timestamp("summary_generated_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Job status history table
export const jobStatusHistory = pgTable("job_status_history", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  jobId: uuid("job_id").references(() => jobs.id, { onDelete: 'cascade' }).notNull(),
  oldStatus: varchar("old_status", { length: 50 }),
  newStatus: varchar("new_status", { length: 50 }).notNull(),
  changedBy: uuid("changed_by").references(() => users.id).notNull(),
  changedAt: timestamp("changed_at").defaultNow().notNull(),
});

// Notification rules table
export const notificationRules = pgTable("notification_rules", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => offices.id).notNull(),
  status: varchar("status", { length: 50 }).notNull(),
  maxDays: integer("max_days").notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  smsEnabled: boolean("sms_enabled").default(false).notNull(),
  smsTemplate: text("sms_template"),
  notifyRoles: jsonb("notify_roles").default([]).notNull(),
  notifyUsers: jsonb("notify_users").default([]).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Notifications table
export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid("user_id").references(() => users.id).notNull(),
  actorId: uuid("actor_id").references(() => users.id),
  type: notificationTypeEnum("type").notNull(),
  jobId: uuid("job_id").references(() => jobs.id, { onDelete: 'cascade' }),
  title: text("title").notNull(),
  message: text("message").notNull(),
  metadata: jsonb("metadata"),
  linkTo: text("link_to"),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  userIdReadAtIdx: sql`CREATE INDEX IF NOT EXISTS notifications_user_id_read_at_idx ON notifications (user_id, read_at)`,
}));

// SMS opt-ins table
export const smsOptIns = pgTable("sms_opt_ins", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  phone: varchar("phone", { length: 20 }).notNull(),
  officeId: uuid("office_id").references(() => offices.id).notNull(),
  ipAddress: varchar("ip_address", { length: 45 }),
  userAgent: text("user_agent"),
  sourceUrl: text("source_url"),
  consentedAt: timestamp("consented_at").defaultNow().notNull(),
});

// SMS logs table
export const smsLogs = pgTable("sms_logs", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  jobId: uuid("job_id").references(() => jobs.id, { onDelete: 'set null' }),
  phone: varchar("phone", { length: 20 }).notNull(),
  message: text("message").notNull(),
  status: varchar("status", { length: 20 }).notNull(),
  messageSid: varchar("message_sid", { length: 100 }),
  errorCode: varchar("error_code", { length: 20 }),
  errorMessage: text("error_message"),
  sentAt: timestamp("sent_at").defaultNow().notNull(),
});

// Admin audit logs table
export const adminAuditLogs = pgTable("admin_audit_logs", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  adminId: uuid("admin_id").references(() => users.id).notNull(),
  action: text("action").notNull(),
  targetType: varchar("target_type", { length: 50 }).notNull(),
  targetId: uuid("target_id").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Job analytics table
export const jobAnalytics = pgTable("job_analytics", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => offices.id).notNull(),
  date: timestamp("date").notNull(),
  totalJobsCreated: integer("total_jobs_created").default(0).notNull(),
  jobsByStatus: jsonb("jobs_by_status").default({}).notNull(),
  jobsByType: jsonb("jobs_by_type").default({}).notNull(),
  avgCompletionTime: integer("avg_completion_time"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Platform analytics table
export const platformAnalytics = pgTable("platform_analytics", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  date: timestamp("date").notNull(),
  totalOffices: integer("total_offices").default(0).notNull(),
  activeOffices: integer("active_offices").default(0).notNull(),
  totalUsers: integer("total_users").default(0).notNull(),
  totalJobsCreated: integer("total_jobs_created").default(0).notNull(),
  jobsByStatus: jsonb("jobs_by_status").default({}).notNull(),
  jobsByType: jsonb("jobs_by_type").default({}).notNull(),
  avgCompletionTime: integer("avg_completion_time"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// PHI access logs table for HIPAA compliance
export const phiAccessLogs = pgTable("phi_access_logs", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid("user_id").references(() => users.id).notNull(),
  officeId: uuid("office_id").references(() => offices.id),
  action: varchar("action", { length: 50 }).notNull(),
  entityType: varchar("entity_type", { length: 50 }).notNull(),
  entityId: varchar("entity_id", { length: 100 }).notNull(),
  orderId: varchar("order_id", { length: 50 }),
  ipAddress: varchar("ip_address", { length: 45 }),
  userAgent: text("user_agent"),
  details: jsonb("details"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// =============================================
// PORTAL TABLES (cleanly separated from PHI app)
// =============================================

export const portalUsers = pgTable("portal_users", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email", { length: 255 }).notNull().unique(),
  firstName: varchar("first_name", { length: 100 }),
  lastName: varchar("last_name", { length: 100 }),
  passwordHash: text("password_hash").notNull(),
  passwordResetTokenHash: text("password_reset_token_hash"),
  passwordResetExpiresAt: timestamp("password_reset_expires_at"),
  emailVerifiedAt: timestamp("email_verified_at"),
  emailVerificationTokenHash: text("email_verification_token_hash"),
  emailVerificationExpiresAt: timestamp("email_verification_expires_at"),
  firstTrialAt: timestamp("first_trial_at"), // set once when user's first trial is initialized — prevents trial reset exploit
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const portalAccessRequests = pgTable("portal_access_requests", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid("user_id").references(() => portalUsers.id, { onDelete: "cascade" }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  requestedAt: timestamp("requested_at").defaultNow().notNull(),
  reviewedAt: timestamp("reviewed_at"),
  reviewedByUserId: uuid("reviewed_by_user_id").references(() => portalUsers.id, { onDelete: "set null" }),
});

export const portalOffices = pgTable("portal_offices", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 255 }).notNull(),
  address: text("address").notNull(),
  phone: varchar("phone", { length: 30 }).notNull(),
  email: varchar("email", { length: 255 }),
  status: varchar("status", { length: 20 }).default("ACTIVE").notNull(),
  hostReplacementPending: boolean("host_replacement_pending").default(false).notNull(),
  hostReplacementStartedAt: timestamp("host_replacement_started_at"),
  // Stripe subscription fields
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  subscriptionStatus: text("subscription_status").default("trialing"),
  trialEndsAt: timestamp("trial_ends_at"),
  currentPeriodEnd: timestamp("current_period_end"),
  planTier: text("plan_tier").default("standard"),
  pastDueAt: timestamp("past_due_at"),
  // Seat-based pricing fields
  clientSlots: integer("client_slots").default(1).notNull(),
  tabletSlots: integer("tablet_slots").default(0).notNull(),
  pricingPhase: text("pricing_phase").default("standard").notNull(),
  monthlyPriceCents: integer("monthly_price_cents").default(4000).notNull(),
  pricingLockedAt: timestamp("pricing_locked_at"),
  // @deprecated — replaced by clientSlots/tabletSlots. Kept for backward compatibility.
  pricingTier: text("pricing_tier").default("core").notNull(),
  // @deprecated — replaced by tabletSlots > 0. Kept for backward compatibility.
  tabletAddonEnabled: boolean("tablet_addon_enabled").default(false).notNull(),
  // Card-expiring notification dedup: timestamp of last expiring-card email sent.
  // Cleared on successful payment (indicating card was updated).
  cardExpiryNotifiedAt: timestamp("card_expiry_notified_at"),
  // Dunning stage tracking: which past-due notification stages have fired ("day1", "day3", "day5").
  // Cleared when subscription returns to active (pastDueAt cleared).
  lastPastDueNotifiedStage: text("last_past_due_notified_stage"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const stripeWebhookEvents = pgTable("stripe_webhook_events", {
  eventId: varchar("event_id", { length: 255 }).primaryKey(),
  eventType: varchar("event_type", { length: 100 }).notNull(),
  processedAt: timestamp("processed_at").defaultNow().notNull(),
});

export const portalOfficeAdmins = pgTable("portal_office_admins", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: 'cascade' }).notNull(),
  userId: uuid("user_id").references(() => portalUsers.id, { onDelete: 'cascade' }).notNull(),
  role: varchar("role", { length: 20 }).default("owner").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const portalActivationCodes = pgTable("portal_activation_codes", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: 'cascade' }).notNull(),
  code: varchar("code", { length: 64 }).notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const portalHosts = pgTable("portal_hosts", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: 'cascade' }).notNull(),
  installationId: varchar("installation_id", { length: 255 }).notNull(),
  hostFingerprint256: varchar("host_fingerprint256", { length: 255 }).notNull(),
  hostTokenHash: varchar("host_token_hash", { length: 255 }).notNull(),
  appVersion: varchar("app_version", { length: 50 }),
  activatedAt: timestamp("activated_at").defaultNow().notNull(),
  lastCheckinAt: timestamp("last_checkin_at"),
  deactivatedAt: timestamp("deactivated_at"),
  lastSeenIp: varchar("last_seen_ip", { length: 45 }),
  localAddresses: jsonb("local_addresses"),
  pairingCode: varchar("pairing_code", { length: 32 }),
  tlsFingerprint256: varchar("tls_fingerprint256", { length: 255 }),
  connectionInfoUpdatedAt: timestamp("connection_info_updated_at"),
  metrics: jsonb("metrics"), // { activeJobs, archivedJobs, totalUsers, clientCount, platform }
});

export const portalDesktopClaims = pgTable("portal_desktop_claims", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: "cascade" }).notNull(),
  tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
  tokenLast4: varchar("token_last4", { length: 4 }).notNull(),
  status: portalClaimStatusEnum("status").default("issued").notNull(),
  purpose: portalClaimPurposeEnum("purpose").default("host_setup").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  consumedAt: timestamp("consumed_at"),
  consumedByHostFingerprint: varchar("consumed_by_host_fingerprint", { length: 255 }),
  createdByUserId: uuid("created_by_user_id").references(() => portalUsers.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const portalAuditEvents = pgTable("portal_audit_events", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: "cascade" }).notNull(),
  eventType: portalAuditEventTypeEnum("event_type").notNull(),
  actorUserId: uuid("actor_user_id").references(() => portalUsers.id, { onDelete: "set null" }),
  metadata: jsonb("metadata").default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Invite codes for Client computers joining an office
export const portalInviteCodes = pgTable("portal_invite_codes", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: "cascade" }).notNull(),
  codeHash: text("code_hash").notNull(),
  codeLast4: text("code_last4").notNull(),
  createdBy: uuid("created_by").references(() => portalUsers.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedCount: integer("used_count").default(0).notNull(),
  maxUses: integer("max_uses").default(999).notNull(),
  revokedAt: timestamp("revoked_at"),
  status: text("status").default("active").notNull(),
});

// Rate limiting table (replaces in-memory Maps)
export const rateLimitLog = pgTable("rate_limit_log", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  ip: text("ip").notNull(),
  endpoint: text("endpoint").notNull(),
  windowStart: timestamp("window_start").notNull(),
  requestCount: integer("request_count").default(1).notNull(),
});

// =============================================
// PATIENT TRACKING LINKS (HIPAA-out-of-scope public order status)
// =============================================
//
// A tracking link gives a patient a public URL to check the status of their
// order(s) without exposing PHI or office identity.
//
// The desktop is the source of truth for job data. otto-web stores a
// snapshot per link in `jobs_snapshot` (JSONB) — the desktop sends the
// current state at create time and pushes updates whenever a tracked
// job's status changes. otto-web never joins to the legacy `jobs` table
// for tracking-link logic, so the feature works for offices whose jobs
// only live in the local desktop SQLite.
//
// Per-job snapshot shape:
//   {
//     id: string,              // desktop job UUID (no FK)
//     jobType: string,         // e.g. "glasses"
//     currentStatus: string,   // e.g. "in_progress"
//     statusChangedAt: ISO8601,
//     history: [{ status, at }]
//   }

export const trackingLinks = pgTable("tracking_links", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  // Opaque 256-bit token, base64url. Indexed unique — primary lookup key.
  token: varchar("token", { length: 64 }).notNull().unique(),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: "cascade" }).notNull(),
  // Whitelist of internal status IDs that should appear on the public page.
  visibleStatuses: jsonb("visible_statuses").default([]).notNull(),
  // Per-job snapshot pushed by the desktop. See header comment for shape.
  jobsSnapshot: jsonb("jobs_snapshot").default([]).notNull(),
  // Office's status configuration (id + label only) so the patient page
  // can render office-custom status IDs that aren't in our static map.
  // Refreshed on every status sync. NEVER contains patient identifiers —
  // status labels only. Length-capped on write.
  // Shape: [{ id: string, label: string }]
  statusCatalog: jsonb("status_catalog").default([]).notNull(),
  // Optional ETA the office wants to surface to the patient.
  eta: timestamp("eta"),
  // Legacy single-string note. Superseded by `notes` (see below) — kept
  // around so existing links don't lose their note on deploy. New writes
  // go through `notes`; the public lookup falls back here when `notes`
  // is empty for backward compatibility.
  customNotes: text("custom_notes"),
  // Timestamped append-only notes log. Each entry:
  //   { id: string, content: string, createdAt: ISO-string }
  // The desktop appends one entry per "Save note" click; the patient
  // page renders these as a chronological timeline alongside status
  // progression. PHI-screened on desktop before reaching the portal.
  notes: jsonb("notes").default([]).notNull(),
  // Soft-delete + lifecycle.
  expiresAt: timestamp("expires_at"),
  revokedAt: timestamp("revoked_at"),
  // Lightweight observability (not PHI).
  viewCount: integer("view_count").default(0).notNull(),
  lastViewedAt: timestamp("last_viewed_at"),
  // Audit fields.
  createdByHostId: uuid("created_by_host_id").references(() => portalHosts.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  officeIdx: index("tracking_links_office_idx").on(table.officeId),
}));

// Audit trail of public lookups — IP is hashed before storage so we keep the
// detection-of-abuse signal without retaining raw IPs against an opaque token
// that may be associated with an individual.
export const trackingLinkViews = pgTable("tracking_link_views", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  trackingLinkId: uuid("tracking_link_id").references(() => trackingLinks.id, { onDelete: "cascade" }).notNull(),
  viewedAt: timestamp("viewed_at").defaultNow().notNull(),
  ipHash: varchar("ip_hash", { length: 64 }),
  userAgent: varchar("user_agent", { length: 255 }),
}, (table) => ({
  linkIdx: index("tracking_link_views_link_idx").on(table.trackingLinkId, table.viewedAt),
}));

export const trackingLinksRelations = relations(trackingLinks, ({ many, one }) => ({
  views: many(trackingLinkViews),
  office: one(portalOffices, { fields: [trackingLinks.officeId], references: [portalOffices.id] }),
}));

export type TrackingLink = typeof trackingLinks.$inferSelect;
export type InsertTrackingLink = typeof trackingLinks.$inferInsert;
export type TrackingLinkView = typeof trackingLinkViews.$inferSelect;

// Per-job snapshot stored in tracking_links.jobs_snapshot.
export interface TrackingJobSnapshot {
  id: string;
  jobType: string;
  currentStatus: string;
  statusChangedAt: string;
  history?: Array<{ status: string; at: string }>;
}

// Portal relations
export const portalUserRelations = relations(portalUsers, ({ many }) => ({
  officeAdmins: many(portalOfficeAdmins),
  accessRequests: many(portalAccessRequests, { relationName: "portal_access_requests_user" }),
  reviewedAccessRequests: many(portalAccessRequests, { relationName: "portal_access_requests_reviewed_by" }),
}));

export const portalOfficeRelations = relations(portalOffices, ({ many }) => ({
  admins: many(portalOfficeAdmins),
  activationCodes: many(portalActivationCodes),
  hosts: many(portalHosts),
  desktopClaims: many(portalDesktopClaims),
  auditEvents: many(portalAuditEvents),
}));

export const portalOfficeAdminRelations = relations(portalOfficeAdmins, ({ one }) => ({
  office: one(portalOffices, { fields: [portalOfficeAdmins.officeId], references: [portalOffices.id] }),
  user: one(portalUsers, { fields: [portalOfficeAdmins.userId], references: [portalUsers.id] }),
}));

export const portalActivationCodeRelations = relations(portalActivationCodes, ({ one }) => ({
  office: one(portalOffices, { fields: [portalActivationCodes.officeId], references: [portalOffices.id] }),
}));

export const portalHostRelations = relations(portalHosts, ({ one }) => ({
  office: one(portalOffices, { fields: [portalHosts.officeId], references: [portalOffices.id] }),
}));

export const portalDesktopClaimRelations = relations(portalDesktopClaims, ({ one }) => ({
  office: one(portalOffices, { fields: [portalDesktopClaims.officeId], references: [portalOffices.id] }),
  createdBy: one(portalUsers, { fields: [portalDesktopClaims.createdByUserId], references: [portalUsers.id] }),
}));

export const portalAuditEventRelations = relations(portalAuditEvents, ({ one }) => ({
  office: one(portalOffices, { fields: [portalAuditEvents.officeId], references: [portalOffices.id] }),
  actor: one(portalUsers, { fields: [portalAuditEvents.actorUserId], references: [portalUsers.id] }),
}));

export const portalAccessRequestRelations = relations(portalAccessRequests, ({ one }) => ({
  user: one(portalUsers, {
    fields: [portalAccessRequests.userId],
    references: [portalUsers.id],
    relationName: "portal_access_requests_user",
  }),
  reviewedBy: one(portalUsers, {
    fields: [portalAccessRequests.reviewedByUserId],
    references: [portalUsers.id],
    relationName: "portal_access_requests_reviewed_by",
  }),
}));

// Portal insert schemas
export const insertPortalUserSchema = createInsertSchema(portalUsers).omit({
  id: true,
  createdAt: true,
});

export const insertPortalOfficeSchema = createInsertSchema(portalOffices).omit({
  id: true,
  createdAt: true,
  status: true,
});

export const portalIdempotencyCache = pgTable("portal_idempotency_cache", {
  key: varchar("key", { length: 255 }).primaryKey(),
  responseJson: text("response_json").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

export const portalFeedback = pgTable("portal_feedback", {
  id: serial("id").primaryKey(),
  officeId: uuid("office_id").references(() => portalOffices.id),
  category: varchar("category", { length: 50 }).notNull(),
  message: text("message").notNull(),
  appVersion: varchar("app_version", { length: 50 }),
  platform: varchar("platform", { length: 50 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Daily activity analytics — aggregated usage data shipped from desktop hosts
export const portalOfficeDailyActivity = pgTable("portal_office_daily_activity", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: "cascade" }).notNull(),
  hostId: uuid("host_id").references(() => portalHosts.id, { onDelete: "set null" }),
  date: varchar("date", { length: 10 }).notNull(), // "2025-04-06"
  actionCounts: jsonb("action_counts").default({}).notNull(),
  activeUserCount: integer("active_user_count").default(0).notNull(),
  sessionCount: integer("session_count").default(0).notNull(),
  peakClientCount: integer("peak_client_count").default(0).notNull(),
  peakTabletCount: integer("peak_tablet_count").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  officeDateIdx: uniqueIndex("portal_office_daily_activity_office_date_idx").on(table.officeId, table.date),
}));

export type PortalOfficeDailyActivity = typeof portalOfficeDailyActivity.$inferSelect;

// Raw usage events from desktop apps (hashed userIds, 30-day retention).
// `source` distinguishes the originating UI ("app" = desktop host/client,
// "tablet" = lab tablet) so super-admin can split tablet activity out.
export const portalOfficeRawEvents = pgTable("portal_office_raw_events", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: "cascade" }).notNull(),
  hostId: uuid("host_id").references(() => portalHosts.id, { onDelete: "set null" }),
  userIdHash: varchar("user_id_hash", { length: 64 }).notNull(),
  eventType: varchar("event_type", { length: 50 }).notNull(),
  source: varchar("source", { length: 10 }).default("app").notNull(),
  metadata: jsonb("metadata").default({}).notNull(),
  occurredAt: timestamp("occurred_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  officeOccurredIdx: index("portal_office_raw_events_office_occurred_idx").on(table.officeId, table.occurredAt),
  officeEventTypeIdx: index("portal_office_raw_events_office_event_type_idx").on(table.officeId, table.eventType),
  officeSourceOccurredIdx: index("portal_office_raw_events_office_source_occurred_idx").on(table.officeId, table.source, table.occurredAt),
}));

export type PortalOfficeRawEvent = typeof portalOfficeRawEvents.$inferSelect;

// Portal type exports
export type PortalUser = typeof portalUsers.$inferSelect;
export type InsertPortalUser = z.infer<typeof insertPortalUserSchema>;
export type PortalOffice = typeof portalOffices.$inferSelect;
export type InsertPortalOffice = z.infer<typeof insertPortalOfficeSchema>;
export type PortalOfficeAdmin = typeof portalOfficeAdmins.$inferSelect;
export type PortalActivationCode = typeof portalActivationCodes.$inferSelect;
export type PortalHost = typeof portalHosts.$inferSelect;
export type PortalDesktopClaim = typeof portalDesktopClaims.$inferSelect;
export type PortalAuditEvent = typeof portalAuditEvents.$inferSelect;

// Relations
export const userRelations = relations(users, ({ one, many }) => ({
  office: one(offices, {
    fields: [users.officeId],
    references: [offices.id],
  }),
  createdJobs: many(jobs),
  jobComments: many(jobComments),
}));

export const officeRelations = relations(offices, ({ many }) => ({
  users: many(users),
  jobs: many(jobs),
  archivedJobs: many(archivedJobs),
  joinRequests: many(joinRequests),
  notificationRules: many(notificationRules),
}));

export const jobRelations = relations(jobs, ({ one, many }) => ({
  office: one(offices, {
    fields: [jobs.officeId],
    references: [offices.id],
  }),
  createdBy: one(users, {
    fields: [jobs.createdBy],
    references: [users.id],
  }),
  originalJob: one(jobs, {
    fields: [jobs.originalJobId],
    references: [jobs.id],
  }),
  comments: many(jobComments),
  statusHistory: many(jobStatusHistory),
}));

export const jobCommentRelations = relations(jobComments, ({ one }) => ({
  job: one(jobs, {
    fields: [jobComments.jobId],
    references: [jobs.id],
  }),
  author: one(users, {
    fields: [jobComments.authorId],
    references: [users.id],
  }),
}));

// Schema exports
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertOfficeSchema = createInsertSchema(offices).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertJobSchema = createInsertSchema(jobs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  orderId: true,
}).extend({
  jobType: z.string().min(1, "Job type is required"),
  status: z.string().min(1, "Status is required"),
  statusChangedAt: z.date().or(z.string().transform(str => new Date(str))).optional(),
});

export const insertJobCommentSchema = createInsertSchema(jobComments).omit({
  id: true,
  createdAt: true,
});

export const insertCommentReadSchema = createInsertSchema(commentReads).omit({
  id: true,
  lastReadAt: true,
});

export const insertJobFlagSchema = createInsertSchema(jobFlags).omit({
  id: true,
  createdAt: true,
});

export const insertNotificationRuleSchema = createInsertSchema(notificationRules).omit({
  id: true,
  createdAt: true,
});

export const insertInvitationSchema = createInsertSchema(invitations).omit({
  id: true,
  createdAt: true,
  expiresAt: true,
  token: true,
});

export const insertSmsOptInSchema = createInsertSchema(smsOptIns).omit({
  id: true,
  consentedAt: true,
});

export const insertAdminAuditLogSchema = createInsertSchema(adminAuditLogs).omit({
  id: true,
  createdAt: true,
});

export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
});

export const insertJobAnalyticsSchema = createInsertSchema(jobAnalytics).omit({
  id: true,
  createdAt: true,
});

export const insertPlatformAnalyticsSchema = createInsertSchema(platformAnalytics).omit({
  id: true,
  createdAt: true,
});

export const insertPhiAccessLogSchema = createInsertSchema(phiAccessLogs).omit({
  id: true,
  createdAt: true,
});

// Type exports
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Office = typeof offices.$inferSelect;
export type InsertOffice = z.infer<typeof insertOfficeSchema>;
export type Job = typeof jobs.$inferSelect;
export type InsertJob = z.infer<typeof insertJobSchema>;
export type ArchivedJob = typeof archivedJobs.$inferSelect;
export type JobComment = typeof jobComments.$inferSelect;
export type InsertJobComment = z.infer<typeof insertJobCommentSchema>;
export type CommentRead = typeof commentReads.$inferSelect;
export type InsertCommentRead = z.infer<typeof insertCommentReadSchema>;
export type JobFlag = typeof jobFlags.$inferSelect;
export type InsertJobFlag = z.infer<typeof insertJobFlagSchema>;
export type NotificationRule = typeof notificationRules.$inferSelect;
export type InsertNotificationRule = z.infer<typeof insertNotificationRuleSchema>;
export type Invitation = typeof invitations.$inferSelect;
export type InsertInvitation = z.infer<typeof insertInvitationSchema>;
export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type SmsOptIn = typeof smsOptIns.$inferSelect;
export type InsertSmsOptIn = z.infer<typeof insertSmsOptInSchema>;
export type AdminAuditLog = typeof adminAuditLogs.$inferSelect;
export type InsertAdminAuditLog = z.infer<typeof insertAdminAuditLogSchema>;
export type JobAnalytics = typeof jobAnalytics.$inferSelect;
export type InsertJobAnalytics = z.infer<typeof insertJobAnalyticsSchema>;
export type PlatformAnalytics = typeof platformAnalytics.$inferSelect;
export type InsertPlatformAnalytics = z.infer<typeof insertPlatformAnalyticsSchema>;
export type JoinRequest = typeof joinRequests.$inferSelect;
export type PhiAccessLog = typeof phiAccessLogs.$inferSelect;
export type InsertPhiAccessLog = z.infer<typeof insertPhiAccessLogSchema>;

// Custom type for join request with requester details (returned by API)
export type JoinRequestWithRequester = {
  id: string;
  message: string | null;
  status: string;
  createdAt: Date;
  requester: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
};

// Custom type for job comment with author details (returned by API)
export type JobCommentWithAuthor = JobComment & {
  author: {
    id: string;
    firstName: string;
    lastName: string;
  };
};
