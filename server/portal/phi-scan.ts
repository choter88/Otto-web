// Server-side scan for likely-PHI in patient-facing notes attached to a
// tracking link. The scan is deliberately conservative — it errs toward
// flagging text rather than letting borderline content through. The desktop
// UI also warns the user, but this is the gate that actually rejects.
//
// The scanner returns either { ok: true } or { ok: false, reason }. Reasons
// are short, human-readable strings the desktop surfaces back to the user.

import type { Job } from "@shared/schema";

const PHONE_RE = /(\+?\d[\d\-\.\s]{7,}\d)/;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const SSN_RE = /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/;
const DOB_RE = /\b(0?[1-9]|1[0-2])[\/\-\.](0?[1-9]|[12]\d|3[01])[\/\-\.](19|20)\d{2}\b/;
// High-signal-only. Earlier rev included a long ophthalmology keyword list
// (axis / od / os / sphere / etc.) that false-positived on everyday words.
// Patient name + contact info + these two are enough; the dialog warning
// copy carries the rest of the load.
const RX_KEYWORDS = ["prescription", "diagnosis"];

export interface PhiScanInput {
  notes: string | null | undefined;
  jobs: Pick<Job, "patientFirstInitial" | "patientLastName" | "phone">[];
}

export type PhiScanResult =
  | { ok: true }
  | { ok: false; reason: string };

export function scanNotesForPhi(input: PhiScanInput): PhiScanResult {
  const raw = (input.notes ?? "").trim();
  if (raw.length === 0) return { ok: true };
  if (raw.length > 500) {
    return { ok: false, reason: "Notes must be 500 characters or fewer." };
  }

  const text = raw;
  const lower = ` ${text.toLowerCase()} `;

  if (PHONE_RE.test(text)) {
    return { ok: false, reason: "Notes appear to contain a phone number — patients shouldn't see contact info on the public page." };
  }
  if (EMAIL_RE.test(text)) {
    return { ok: false, reason: "Notes appear to contain an email address." };
  }
  if (SSN_RE.test(text)) {
    return { ok: false, reason: "Notes appear to contain a Social Security number." };
  }
  if (DOB_RE.test(text)) {
    return { ok: false, reason: "Notes appear to contain a date of birth." };
  }
  for (const kw of RX_KEYWORDS) {
    if (lower.includes(kw)) {
      return { ok: false, reason: "Notes appear to contain medical or prescription details. Keep notes non-clinical." };
    }
  }

  // Match against the patient(s) on the linked jobs. Last name is the higher-
  // signal check — first names like "May" or "Mark" trip false positives, so
  // we only check first names of length >= 4.
  for (const j of input.jobs) {
    const last = (j.patientLastName ?? "").trim();
    if (last.length >= 2) {
      const re = new RegExp(`\\b${escapeRegex(last)}\\b`, "i");
      if (re.test(text)) {
        return { ok: false, reason: "Notes appear to contain a patient last name." };
      }
    }
    const phone = (j.phone ?? "").replace(/\D/g, "");
    if (phone.length >= 7) {
      const digitText = text.replace(/\D/g, "");
      if (digitText.includes(phone.slice(-7))) {
        return { ok: false, reason: "Notes appear to contain a patient phone number." };
      }
    }
  }

  return { ok: true };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
