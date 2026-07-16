// Source-assertion tests (no DB): server/portal/super-admin.ts pulls in `db`
// (real Postgres connection) at import time, so importing it here would need
// a live database. Instead we assert directly on the source text that the
// office-delete handler no longer erases the office's audit trail (HIPAA
// 164.316 retention) and that it logs an `office_deleted` event before the
// office row is removed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const superAdminSrc = readFileSync(
  path.join(import.meta.dirname, "portal", "super-admin.ts"),
  "utf8",
);
const schemaSrc = readFileSync(
  path.join(import.meta.dirname, "..", "shared", "schema.ts"),
  "utf8",
);

test("office-delete handler no longer wipes portal_audit_events", () => {
  assert.ok(
    !superAdminSrc.includes("delete(portalAuditEvents)"),
    "expected the DELETE /offices/:officeId handler to stop deleting portalAuditEvents",
  );
});

test("office-delete handler logs an office_deleted audit event", () => {
  assert.ok(
    superAdminSrc.includes("office_deleted"),
    "expected the DELETE /offices/:officeId handler to insert an office_deleted audit event",
  );
});

test("portal_audit_event_type enum includes office_deleted", () => {
  assert.ok(
    schemaSrc.includes('"office_deleted"'),
    "expected portalAuditEventTypeEnum to include \"office_deleted\"",
  );
});

test("portalAuditEvents.officeId no longer cascades on office deletion", () => {
  const tableMatch = schemaSrc.match(
    /export const portalAuditEvents = pgTable\("portal_audit_events", \{[\s\S]*?\n\}\);/,
  );
  assert.ok(tableMatch, "expected to find the portalAuditEvents table definition");

  const officeIdLine = tableMatch![0]
    .split("\n")
    .find((line) => line.trim().startsWith("officeId: uuid("));
  assert.ok(officeIdLine, "expected to find the officeId column inside portalAuditEvents");
  assert.ok(
    !officeIdLine!.includes("references("),
    `expected portalAuditEvents.officeId to have no FK reference (so office deletion can't cascade audit rows away), got: ${officeIdLine}`,
  );
});
