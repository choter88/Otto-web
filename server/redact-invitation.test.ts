import { test } from "node:test";
import assert from "node:assert/strict";
import { redactInvitation } from "./redact-invitation";

test("redacted invitation omits token", () => {
  const out = redactInvitation({ id: "i1", email: "x@y.co", role: "manager", status: "pending", token: "SECRET", createdAt: new Date() });
  assert.ok(!("token" in out));
  assert.equal(out.email, "x@y.co");
});

test("redacted invitation preserves other fields", () => {
  const date = new Date();
  const out = redactInvitation({ id: "i2", email: "test@example.com", role: "staff", status: "accepted", token: "HIDDEN", createdAt: date, officeId: "o1", invitedBy: "u1" });
  assert.equal(out.id, "i2");
  assert.equal(out.email, "test@example.com");
  assert.equal(out.role, "staff");
  assert.equal(out.status, "accepted");
  assert.equal(out.officeId, "o1");
  assert.equal(out.invitedBy, "u1");
});
