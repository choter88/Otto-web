import { test } from "node:test";
import assert from "node:assert/strict";
import { superAdminMfaBlocked } from "./auth";

/**
 * Unit coverage for the pure predicate that makes MFA mandatory (not
 * advisory) for super_admins on privileged routes (A6, 164.312(d)). See
 * requireSuperAdmin in ./auth.ts, which wires this into the DB-backed
 * middleware — that part isn't unit-tested here since it needs a live user
 * lookup; this covers the actual gating logic.
 */

test("super_admin with no MFA enrolled is blocked", () => {
  assert.equal(superAdminMfaBlocked(true, null), true);
});

test("super_admin with no MFA field set (undefined) is blocked", () => {
  assert.equal(superAdminMfaBlocked(true, undefined), true);
});

test("super_admin with MFA enrolled is not blocked", () => {
  assert.equal(superAdminMfaBlocked(true, new Date()), false);
});

test("non-super-admin is never blocked, regardless of MFA state", () => {
  assert.equal(superAdminMfaBlocked(false, null), false);
  assert.equal(superAdminMfaBlocked(false, undefined), false);
  assert.equal(superAdminMfaBlocked(false, new Date()), false);
});
