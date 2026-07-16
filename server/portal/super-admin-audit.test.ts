// Pure unit tests for buildSuperAdminAuditEvent — no DB, no Express app.
// HIPAA 164.312(b): every request that reaches the portal super-admin
// router is a super_admin reading/writing another office's data, and this
// helper is what turns that request into the audit-event row.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSuperAdminAuditEvent, buildAdminAuditLogArgs, officeIdFromPath } from "./super-admin-audit";

test("derives officeId, actorUserId, and entity metadata from an office-scoped route", () => {
  const result = buildSuperAdminAuditEvent({
    method: "GET",
    path: "/offices/o5",
    params: { officeId: "o5" },
    query: {},
    session: { portalUserId: "admin1" },
  });

  assert.deepEqual(result, {
    eventType: "super_admin_access",
    officeId: "o5",
    actorUserId: "admin1",
    metadata: {
      method: "GET",
      path: "/offices/o5",
      entity: "offices",
      entityId: "o5",
    },
  });
});

test("a request with no target office (e.g. /overview) still logs, with officeId null, and doesn't throw", () => {
  assert.doesNotThrow(() => {
    const result = buildSuperAdminAuditEvent({
      method: "GET",
      path: "/overview",
      params: {},
      query: {},
      session: { portalUserId: "admin1" },
    });
    assert.equal(result.officeId, null);
    assert.equal(result.metadata.entityId, null);
    assert.equal(result.metadata.entity, "overview");
  });
});

test("actorUserId is null when there is no portal session", () => {
  const result = buildSuperAdminAuditEvent({
    method: "DELETE",
    path: "/offices/o9",
    params: { officeId: "o9" },
    query: {},
    session: undefined,
  });
  assert.equal(result.actorUserId, null);
  assert.equal(result.officeId, "o9");
});

test("actorUserId is null when session exists but has no portalUserId", () => {
  const result = buildSuperAdminAuditEvent({
    method: "GET",
    path: "/offices",
    params: {},
    query: {},
    session: {},
  });
  assert.equal(result.actorUserId, null);
});

test("missing params/query entirely doesn't throw and yields null officeId", () => {
  assert.doesNotThrow(() => {
    const result = buildSuperAdminAuditEvent({
      method: "GET",
      path: "/slot-optimization",
    } as any);
    assert.equal(result.officeId, null);
    assert.equal(result.actorUserId, null);
  });
});

// This is the load-bearing case: `router.use(...)` middleware registered
// right after `router.use(requireSuperAdmin)` runs BEFORE Express matches
// the specific route pattern, so `req.params` is still `{}` for
// path-scoped routes like `/offices/:officeId/extend-trial` at that point
// (verified empirically against express's router). The helper must not
// silently return officeId: null for these — it falls back to parsing the
// id out of req.path.
test("falls back to parsing officeId out of the path when req.params isn't populated yet", () => {
  const result = buildSuperAdminAuditEvent({
    method: "POST",
    path: "/offices/abc-123/extend-trial",
    params: {},
    query: {},
    session: { portalUserId: "admin1" },
  });
  assert.equal(result.officeId, "abc-123");
  assert.equal(result.metadata.entityId, "abc-123");
});

test("falls back to the officeId query filter for analytics routes like /usage/trends?officeId=", () => {
  const result = buildSuperAdminAuditEvent({
    method: "GET",
    path: "/usage/trends",
    params: {},
    query: { officeId: "zzz9", days: "30" },
    session: { portalUserId: "admin1" },
  });
  assert.equal(result.officeId, "zzz9");
  // metadata.entityId must fall back to the same query-param officeId as
  // the top-level officeId field — previously this stayed null while
  // officeId resolved to "zzz9".
  assert.equal(result.metadata.entityId, "zzz9");
});

test("eventType is always the literal super_admin_access", () => {
  const result = buildSuperAdminAuditEvent({
    method: "GET",
    path: "/offices",
    params: {},
    query: {},
    session: { portalUserId: "admin1" },
  });
  assert.equal(result.eventType, "super_admin_access");
});

// ── officeIdFromPath (shared with the v1 admin audit logger) ─────────────

test("officeIdFromPath extracts the id from an /offices/:id path", () => {
  assert.equal(officeIdFromPath("/offices/o5"), "o5");
});

test("officeIdFromPath extracts the id from a nested /offices/:id/... path", () => {
  assert.equal(officeIdFromPath("/offices/abc-123/extend-trial"), "abc-123");
});

test("officeIdFromPath decodes URI-encoded ids", () => {
  assert.equal(officeIdFromPath("/offices/o%205"), "o 5");
});

test("officeIdFromPath returns null for platform-wide paths", () => {
  assert.equal(officeIdFromPath("/overview"), null);
  assert.equal(officeIdFromPath("/stats"), null);
});

// ── buildAdminAuditLogArgs (v1 `/api/admin/*` equivalent) ────────────────
// Mirrors the buildSuperAdminAuditEvent tests above, since both builders
// share officeIdFromPath and the same "path, then query officeId" resolution
// order — the difference is buildAdminAuditLogArgs targets admin_audit_logs
// (targetType/targetId), not portalAuditEvents (officeId/metadata.entityId).

test("buildAdminAuditLogArgs: office-scoped path extracts the target id", () => {
  const result = buildAdminAuditLogArgs({
    method: "PATCH",
    path: "/offices/o5/status",
    query: {},
  });
  assert.deepEqual(result, {
    action: "super_admin_access",
    targetType: "office",
    targetId: "o5",
    metadata: { method: "PATCH", path: "/offices/o5/status" },
  });
});

test("buildAdminAuditLogArgs: a platform-wide path like /stats has a null targetId", () => {
  const result = buildAdminAuditLogArgs({
    method: "GET",
    path: "/stats",
    query: {},
  });
  assert.equal(result.targetId, null);
  assert.equal(result.targetType, "platform");
});

test("buildAdminAuditLogArgs: falls back to the officeId query param when the path doesn't carry one", () => {
  const result = buildAdminAuditLogArgs({
    method: "GET",
    path: "/activity",
    query: { officeId: "zzz9" },
  });
  assert.equal(result.targetId, "zzz9");
  assert.equal(result.targetType, "office");
});

test("buildAdminAuditLogArgs: missing query entirely doesn't throw and yields a null targetId", () => {
  assert.doesNotThrow(() => {
    const result = buildAdminAuditLogArgs({ method: "GET", path: "/errors" } as any);
    assert.equal(result.targetId, null);
    assert.equal(result.targetType, "platform");
  });
});
