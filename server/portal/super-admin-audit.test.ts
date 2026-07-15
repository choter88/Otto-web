// Pure unit tests for buildSuperAdminAuditEvent — no DB, no Express app.
// HIPAA 164.312(b): every request that reaches the portal super-admin
// router is a super_admin reading/writing another office's data, and this
// helper is what turns that request into the audit-event row.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSuperAdminAuditEvent } from "./super-admin-audit";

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
