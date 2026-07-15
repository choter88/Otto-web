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
// DEPLOY ORDER: ALTER TYPE portal_audit_event_type ADD VALUE 'super_admin_access';
// applied to prod before this deploys (not drizzle-kit push).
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
  "office_deleted",
  "super_admin_access",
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
  // Backs the unread-count + list-by-user queries (server/storage.ts). Previously a raw
  // sql`CREATE INDEX` string here, which drizzle-kit push does NOT execute — so the index
  // never actually existed. Real builder now (user_id is the leading col, serves userId-only too).
  userIdReadAtIdx: index("notifications_user_id_read_at_idx").on(table.userId, table.readAt),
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
  // TOTP MFA (A6, 164.312(d)). mfaSecret is set on enrollment but MFA isn't
  // active until mfaEnabledAt is set (after the user proves possession via
  // verify-enroll). mfaRecoveryHashes stores sha256 hashes only — never
  // plaintext; codes are shown once at verify-enroll time.
  // DEPLOY ORDER: ALTER TABLE portal_users ADD COLUMN IF NOT EXISTS mfa_secret text,
  // ADD COLUMN IF NOT EXISTS mfa_enabled_at timestamp,
  // ADD COLUMN IF NOT EXISTS mfa_recovery_hashes text[]
  // applied to prod before this deploys (not drizzle-kit push).
  mfaSecret: text("mfa_secret"),
  mfaEnabledAt: timestamp("mfa_enabled_at"),
  mfaRecoveryHashes: text("mfa_recovery_hashes").array(),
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
  // Per-status synonym choice for the patient-facing tracking page. Maps
  // each PatientStatus enum value to an integer index into the synonym
  // list defined in server/portal/tracking-status-map.ts. Defaults to
  // index 0 (canonical) for any status not present. Single small int
  // per status — no free text reaches the portal.
  // Shape: { received: 0, sent_to_lab: 1, in_progress: 2, ... }
  trackingLabelChoices: jsonb("tracking_label_choices").default({}).notNull(),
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

// Client recovery tokens. Each Client computer (a staff terminal that
// connects to the office's Host over LAN) holds an opaque long-lived
// recovery token issued by the Host at first pairing. When the Host
// is replaced and the Client's stored hostUrl/fingerprint goes stale,
// the Client uses this token to query the portal for the new Host's
// discovery info — automatically, no portal login required.
//
// Storage model: the token plaintext is shown ONCE in the issue
// response and forwarded straight to the Client; the portal keeps
// only the SHA256 hash. Lookups hash the incoming token and compare.
// Office admins (and the Client's "Uninstall and remove from
// account" flow) revoke by setting `revoked_at`.
export const portalClientRecoveries = pgTable("portal_client_recoveries", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: "cascade" }).notNull(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  // Optional label so the office's device list can show which Client
  // a row belongs to ("Front desk Mac mini" etc.) — provided by the
  // Host at issue time.
  label: varchar("label", { length: 120 }),
  // Audit fields.
  createdAt: timestamp("created_at").defaultNow().notNull(),
  lastUsedAt: timestamp("last_used_at"),
  revokedAt: timestamp("revoked_at"),
}, (table) => ({
  officeIdx: index("portal_client_recoveries_office_idx").on(table.officeId),
}));

export type PortalClientRecovery = typeof portalClientRecoveries.$inferSelect;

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
}, (table) => ({
  // Correctness backstop: at most one ACTIVE host per office — the invariant ~20 call sites assume.
  // Enforced app-side via SELECT ... FOR UPDATE; this partial unique index is the DB-level guard.
  officeActiveUnique: uniqueIndex("portal_hosts_office_active_unique")
    .on(table.officeId)
    .where(sql`deactivated_at is null`),
}));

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
}, (table) => ({
  // Backs office+status claim lookups (server/portal/desktop.ts, offices.ts). Postgres scans the
  // btree backwards for ORDER BY created_at DESC, so no explicit DESC on the index is needed.
  officeStatusIdx: index("portal_desktop_claims_office_status_idx").on(table.officeId, table.status, table.createdAt),
}));

export const portalAuditEvents = pgTable("portal_audit_events", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  // No FK: append-only audit log must survive office deletion (retains the deleted office's id).
  // Nullable: platform-wide super_admin_access events (e.g. GET /overview) have no target office —
  // forcing those onto a fake sentinel office id would be a footgun, so null means "no office".
  officeId: uuid("office_id"),
  eventType: portalAuditEventTypeEnum("event_type").notNull(),
  actorUserId: uuid("actor_user_id").references(() => portalUsers.id, { onDelete: "set null" }),
  metadata: jsonb("metadata").default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  // Backs office audit-log views (desktop.ts, super-admin.ts): WHERE office_id=? ORDER BY created_at DESC.
  officeCreatedIdx: index("portal_audit_events_office_created_idx").on(table.officeId, table.createdAt),
}));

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
}, (table) => ({
  // Backs office+status invite-code lookups (server/portal/licensing.ts, invite-codes.ts).
  officeStatusIdx: index("portal_invite_codes_office_status_idx").on(table.officeId, table.status),
}));

// Rate limiting table (replaces in-memory Maps)
export const rateLimitLog = pgTable("rate_limit_log", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  ip: text("ip").notNull(),
  endpoint: text("endpoint").notNull(),
  windowStart: timestamp("window_start").notNull(),
  requestCount: integer("request_count").default(1).notNull(),
}, (table) => ({
  // Hot path: every rate-limited request runs UPDATE ... WHERE ip=? AND endpoint=? AND window_start=?
  // (server/rate-limit.ts). Pruning cron is disabled, so this table can grow — the index matters.
  ipEndpointIdx: index("rate_limit_log_ip_endpoint_idx").on(table.ip, table.endpoint, table.windowStart),
}));

// =============================================
// PATIENT TRACKING LINKS (minimized — opaque token + status events only)
// =============================================
//
// Privacy invariant: the portal stores ONLY an opaque random token mapped
// to a sequence of (status enum, timestamp) events. No patient identity,
// no office identity reachable from the public surface, no order details,
// no free-text notes, no ETA, no jobType, no labels.
//
// The desktop holds everything else (jobType, ETA, notes, custom statuses,
// per-link visibility config). It translates its internal status model
// into one of the canonical PatientStatus enum values from
// `server/portal/tracking-status-map.ts` before sending an event.
//
// `office_id` and `created_by_host_id` are retained for INTERNAL use only
// (rate-limit scoping, link-lifecycle authorization). Neither is exposed
// via the public `/api/track/:token` endpoint nor inferrable from any
// public response.
//
// `tracking_link_jobs` exists so the desktop's `/list?jobIds=…` query can
// resolve which links cover which local jobs. The stored values are the
// desktop's opaque job UUIDs only — no patient data is recoverable from
// the portal alone. Old desktop versions during rollout depend on this.

export const trackingLinks = pgTable("tracking_links", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  // Opaque 128-bit token, base64url. randomBytes(16) → 22 chars. Unique.
  token: varchar("token", { length: 64 }).notNull().unique(),
  officeId: uuid("office_id").references(() => portalOffices.id, { onDelete: "cascade" }).notNull(),
  // Soft-delete + lifecycle.
  expiresAt: timestamp("expires_at"),
  revokedAt: timestamp("revoked_at"),
  // Audit fields. `createdByHostId` is internal-only.
  createdByHostId: uuid("created_by_host_id").references(() => portalHosts.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  officeIdx: index("tracking_links_office_idx").on(table.officeId),
}));

// Append-only event log. Each row is one (status enum, occurred_at) pair.
// `status` is constrained at the application layer to the PatientStatus
// enum in `server/portal/tracking-status-map.ts`. Stored as varchar so
// future enum additions don't require a schema migration; rejected at
// the request layer if out-of-vocabulary.
export const trackingLinkEvents = pgTable("tracking_link_events", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  trackingLinkId: uuid("tracking_link_id").references(() => trackingLinks.id, { onDelete: "cascade" }).notNull(),
  status: varchar("status", { length: 32 }).notNull(),
  occurredAt: timestamp("occurred_at").notNull(),
  recordedAt: timestamp("recorded_at").defaultNow().notNull(),
}, (table) => ({
  linkIdx: index("tracking_link_events_link_idx").on(table.trackingLinkId, table.occurredAt),
  // Idempotency on retry: a desktop replaying the same (status, occurredAt)
  // pair after a network hiccup is a no-op.
  uniqEvent: uniqueIndex("tracking_link_events_uniq")
    .on(table.trackingLinkId, table.status, table.occurredAt),
}));

// Job coverage. Job IDs are opaque desktop-generated UUIDs — no patient
// data is recoverable from these alone. Kept so the desktop's existing
// "find links covering these jobs" lookup keeps working across rollout.
export const trackingLinkJobs = pgTable("tracking_link_jobs", {
  trackingLinkId: uuid("tracking_link_id").references(() => trackingLinks.id, { onDelete: "cascade" }).notNull(),
  jobId: varchar("job_id", { length: 64 }).notNull(),
}, (table) => ({
  pk: uniqueIndex("tracking_link_jobs_pk").on(table.trackingLinkId, table.jobId),
  jobIdx: index("tracking_link_jobs_job_idx").on(table.jobId),
}));

export const trackingLinksRelations = relations(trackingLinks, ({ many, one }) => ({
  events: many(trackingLinkEvents),
  jobs: many(trackingLinkJobs),
  office: one(portalOffices, { fields: [trackingLinks.officeId], references: [portalOffices.id] }),
}));

export type TrackingLink = typeof trackingLinks.$inferSelect;
export type InsertTrackingLink = typeof trackingLinks.$inferInsert;
export type TrackingLinkEvent = typeof trackingLinkEvents.$inferSelect;
export type TrackingLinkJob = typeof trackingLinkJobs.$inferSelect;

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
