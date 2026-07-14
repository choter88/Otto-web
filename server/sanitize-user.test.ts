import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeUser } from "./sanitize-user";

test("sanitizeUser removes the password hash but keeps other fields", () => {
  const out = sanitizeUser({
    id: "u1",
    email: "a@b.com",
    password: "deadbeef.salt",
    firstName: "Ada",
    role: "owner",
  });
  assert.equal((out as Record<string, unknown>).password, undefined);
  assert.equal(out.email, "a@b.com");
  assert.equal(out.firstName, "Ada");
  assert.equal(out.role, "owner");
});

test("sanitizeUser also removes pinHash if present", () => {
  const out = sanitizeUser({ id: "u1", password: "x", pinHash: "y", role: "staff" });
  assert.equal((out as Record<string, unknown>).password, undefined);
  assert.equal((out as Record<string, unknown>).pinHash, undefined);
  assert.equal(out.role, "staff");
});

test("member list carries no password or pinHash", () => {
  const rows = [{ id: "u1", email: "a@b.co", role: "staff", password: "x.y", pinHash: "z" }];
  const out = rows.map(sanitizeUser);
  assert.ok(!("password" in out[0]) && !("pinHash" in out[0]));
});
