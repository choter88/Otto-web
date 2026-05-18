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

// Finite synonyms per status. The office picks ONE index per status from
// settings; the patient page renders the chosen synonym. Index 0 is the
// canonical label and the fallback when an office hasn't picked or
// picked an out-of-range value. Adding a synonym is additive (existing
// stored indices stay valid). Removing a synonym requires migrating
// affected offices first — don't shorten lists casually.
export const PATIENT_STATUS_SYNONYMS: Record<PatientStatus, readonly string[]> = {
  received: ["Order received", "We've got your order", "Order placed"],
  sent_to_lab: ["Sent to lab", "At the lab", "With the lab"],
  in_progress: ["In production", "Being made", "Crafting your order"],
  quality_check: ["Final quality check", "Quality check", "Final inspection"],
  ready_for_pickup: ["Ready for pickup", "Ready to collect", "Ready for you"],
  completed: ["Picked up", "Order complete", "All done"],
  delayed: ["Delayed", "Running late", "Held up"],
  cancelled: ["Cancelled", "Order cancelled", "No longer in progress"],
};

// Canonical (index-0) labels, kept as a Record for ergonomic lookup when
// the caller doesn't care about office choice.
export const PATIENT_STATUS_LABELS: Record<PatientStatus, string> = Object.fromEntries(
  (PATIENT_STATUS_VALUES as readonly PatientStatus[]).map((s) => [s, PATIENT_STATUS_SYNONYMS[s][0]]),
) as Record<PatientStatus, string>;

export function isPatientStatus(value: unknown): value is PatientStatus {
  return typeof value === "string" && (PATIENT_STATUS_VALUES as readonly string[]).includes(value);
}

/**
 * Resolve the patient-facing label for a status, given the office's
 * stored per-status synonym choice (typically `office.trackingLabelChoices`).
 *
 * - choices missing or not an object → canonical label
 * - choice for this status missing or out of range → canonical label
 *
 * The caller doesn't need to validate choices; defensive normalization
 * happens here. No free-text path: the choice is an integer index into
 * a fixed synonym list defined in this file.
 */
export function labelFor(status: PatientStatus, choices?: Record<string, unknown> | null): string {
  const synonyms = PATIENT_STATUS_SYNONYMS[status];
  if (choices && typeof choices === "object") {
    const raw = (choices as Record<string, unknown>)[status];
    const idx = typeof raw === "number" && Number.isInteger(raw) ? raw : -1;
    if (idx >= 0 && idx < synonyms.length) return synonyms[idx];
  }
  return synonyms[0];
}

/**
 * Validate and normalize a label-choice payload coming from the desktop.
 * Drops unknown statuses and clamps out-of-range indices. Returns a fresh
 * object — the desktop is the source of truth for what choices it sent,
 * we just persist what's valid.
 */
export function normalizeLabelChoices(raw: unknown): Record<PatientStatus, number> {
  const out = {} as Record<PatientStatus, number>;
  if (!raw || typeof raw !== "object") return out;
  const obj = raw as Record<string, unknown>;
  for (const status of PATIENT_STATUS_VALUES) {
    const v = obj[status];
    if (typeof v !== "number" || !Number.isInteger(v)) continue;
    const max = PATIENT_STATUS_SYNONYMS[status].length - 1;
    if (v < 0 || v > max) continue;
    out[status] = v;
  }
  return out;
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
