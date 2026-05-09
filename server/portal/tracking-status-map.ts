// Patient-facing status mapping. Internal IDs (stored on the desktop and
// synced to otto-web) → friendly, generic labels suitable for the public
// tracking page. The mapping is intentionally non-clinical and stripped of
// office-specific terminology so the page stays outside HIPAA scope.
//
// One vocabulary across all opticals — there is no per-office or per-link
// label customization. Patients see the same words regardless of where their
// order was placed.

export const PATIENT_FACING_STATUS_LABELS: Record<string, string> = {
  job_created: "Order received",
  ordered: "Sent to lab",
  in_progress: "In production",
  delayed: "Delayed",
  quality_check: "Final quality check",
  ready_for_pickup: "Ready for pickup",
  completed: "Picked up",
  cancelled: "Cancelled",
};

// Default whitelist surfaced to patients when an office hasn't customized
// per-link visibility. NOTE: `delayed` is intentionally excluded — it's
// rendered as a banner above the timeline when active rather than as a
// permanent timeline step (so patients don't see "Delayed" as a possible
// future state on every page they open).
export const DEFAULT_VISIBLE_STATUSES: string[] = [
  "ordered",
  "in_progress",
  "ready_for_pickup",
];

// `delayed` is a side-state, not a sequential stage. Wherever the renderer
// builds a timeline, it must filter this out and treat the latest non-
// delayed status as the "where are we" anchor.
export const SIDE_STATE_STATUSES: ReadonlySet<string> = new Set(["delayed"]);

export function patientLabelFor(statusId: string): string {
  return PATIENT_FACING_STATUS_LABELS[statusId] ?? toTitleCase(statusId);
}

function toTitleCase(value: string): string {
  return value
    .replace(/_/g, " ")
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}
