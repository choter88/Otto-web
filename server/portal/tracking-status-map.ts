// Canonical patient-facing status vocabulary. Portal-owned. There is no
// per-office or per-link label customization: every patient page across
// every practice renders the same words for the same status id. This is
// the privacy invariant that lets us reason about what the portal can
// possibly serve to a public visitor — only entries from this map.
//
// The desktop translates its rich internal status model (office-custom
// ids, color, order, label overrides) into one of these enum values
// before emitting a `(status, occurred_at)` event to the portal.
// Anything the desktop can't map gets dropped on the desktop side
// rather than smuggled through as free text.

export type PatientStatus =
  | "received"
  | "sent_to_lab"
  | "in_progress"
  | "quality_check"
  | "ready_for_pickup"
  | "completed"
  | "delayed"
  | "cancelled";

export const PATIENT_STATUS_VALUES: readonly PatientStatus[] = [
  "received",
  "sent_to_lab",
  "in_progress",
  "quality_check",
  "ready_for_pickup",
  "completed",
  "delayed",
  "cancelled",
] as const;

export const PATIENT_STATUS_LABELS: Record<PatientStatus, string> = {
  received: "Order received",
  sent_to_lab: "Sent to lab",
  in_progress: "In production",
  quality_check: "Final quality check",
  ready_for_pickup: "Ready for pickup",
  completed: "Picked up",
  delayed: "Delayed",
  cancelled: "Cancelled",
};

export function isPatientStatus(value: unknown): value is PatientStatus {
  return typeof value === "string" && (PATIENT_STATUS_VALUES as readonly string[]).includes(value);
}

export function labelFor(status: PatientStatus): string {
  return PATIENT_STATUS_LABELS[status];
}

// Best-effort mapping from the old free-form status ids the desktop used
// to send (and the values currently sitting in legacy tracking_links rows)
// onto the new canonical enum. Used by the 0027 cleanup script when
// rewriting legacy snapshot history into events, and by the legacy-
// payload compatibility shim in the create/sync endpoints. Anything not
// in this map is dropped — we don't guess.
export const LEGACY_STATUS_ID_TO_ENUM: Record<string, PatientStatus> = {
  job_created: "received",
  received: "received",
  ordered: "sent_to_lab",
  sent_to_lab: "sent_to_lab",
  in_progress: "in_progress",
  in_production: "in_progress",
  quality_check: "quality_check",
  ready_for_pickup: "ready_for_pickup",
  ready: "ready_for_pickup",
  completed: "completed",
  picked_up: "completed",
  delivered: "completed",
  delayed: "delayed",
  cancelled: "cancelled",
  canceled: "cancelled",
};

export function legacyStatusToEnum(raw: unknown): PatientStatus | null {
  if (typeof raw !== "string") return null;
  return LEGACY_STATUS_ID_TO_ENUM[raw.trim().toLowerCase()] ?? null;
}
