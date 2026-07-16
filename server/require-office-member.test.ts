import { test } from "node:test";
import assert from "node:assert/strict";
import { requireOfficeMember } from "./require-office-member";

function run(user: any, paramId: string) {
  const req: any = { isAuthenticated: () => !!user, user, params: { id: paramId } };
  let status = 0; let nexted = false;
  const res: any = { status(c: number) { status = c; return this; }, json() { return this; } };
  requireOfficeMember()(req, res, () => { nexted = true; });
  return { status, nexted };
}

test("blocks unauthenticated", () => assert.equal(run(null, "o1").status, 401));
test("blocks cross-office member", () =>
  assert.equal(run({ officeId: "o1", role: "owner" }, "o2").status, 403));
test("allows same-office member", () =>
  assert.equal(run({ officeId: "o1", role: "staff" }, "o1").nexted, true));
test("allows super_admin cross-office", () =>
  assert.equal(run({ officeId: "o1", role: "super_admin" }, "o2").nexted, true));
