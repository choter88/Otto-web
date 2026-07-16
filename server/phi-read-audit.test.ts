import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildPhiDetails, PHI_AUDITED_ROUTES } from "./phi-read-audit";

// PHI_AUDITED_ROUTES is the declarative coverage record for HIPAA 164.312(b)
// audit controls: every route that reads/writes PHI must be listed here,
// backed by a logPhiAccess call at the route itself. This test just guards
// against the newly-covered routes silently falling out of the list again.
const newlyCoveredRoutes = [
  "/api/migration/export-snapshot",
  "/api/jobs/overdue",
  "/api/jobs/flagged",
  "/api/notifications",
  "/api/admin/activity",
  "/api/jobs/:jobId/summary",
];

for (const route of newlyCoveredRoutes) {
  test(`PHI_AUDITED_ROUTES includes ${route}`, () => {
    assert.ok(
      PHI_AUDITED_ROUTES.includes(route),
      `expected PHI_AUDITED_ROUTES to include "${route}"`,
    );
  });
}

test("PHI_AUDITED_ROUTES has no duplicate entries", () => {
  assert.equal(new Set(PHI_AUDITED_ROUTES).size, PHI_AUDITED_ROUTES.length);
});

// buildPhiDetails is the pure helper the brief asks for: it merges
// {role, outcome: 'success'} with any caller-supplied details, so it can be
// unit-tested without a live DB connection (unlike logPhiAccess itself,
// which lazily imports ./storage only when actually called).
test("buildPhiDetails merges role + outcome ahead of caller-supplied details", () => {
  const req = { user: { id: "u1", role: "manager" } } as any;
  const result = buildPhiDetails(req, { jobCount: 3 });
  assert.deepEqual(result, { role: "manager", outcome: "success", jobCount: 3 });
});

test("buildPhiDetails works with no extra details", () => {
  const req = { user: { id: "u1", role: "owner" } } as any;
  const result = buildPhiDetails(req);
  assert.deepEqual(result, { role: "owner", outcome: "success" });
});

test("buildPhiDetails reflects an undefined role when req.user has none", () => {
  const req = { user: { id: "u1" } } as any;
  const result = buildPhiDetails(req, { foo: "bar" });
  assert.deepEqual(result, { role: undefined, outcome: "success", foo: "bar" });
});

// Source-assertion (no DB): server/migration/export-snapshot.ts pulls in
// `db` (a real Postgres connection) at import time, so importing it here
// would need a live database. Instead we assert directly on the source text
// that the full-office export snapshot route logs the read via
// logPhiAccess with action 'export', in addition to the pre-existing
// admin_audit_logs entry.
const exportSnapshotSrc = readFileSync(
  path.join(import.meta.dirname, "migration", "export-snapshot.ts"),
  "utf8",
);

test("export-snapshot.ts imports logPhiAccess from ../phi-read-audit", () => {
  assert.match(
    exportSnapshotSrc,
    /import\s*\{\s*logPhiAccess\s*\}\s*from\s*["']\.\.\/phi-read-audit["']/,
  );
});

test("export-snapshot.ts calls logPhiAccess with action 'export'", () => {
  assert.match(exportSnapshotSrc, /logPhiAccess\(\s*req\s*,\s*["']export["']/);
});

test("export-snapshot.ts still writes the pre-existing admin_audit_logs entry", () => {
  assert.match(exportSnapshotSrc, /db\.insert\(adminAuditLogs\)/);
});
