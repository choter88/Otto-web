import { test } from "node:test";
import assert from "node:assert/strict";
import { csrfMiddleware, CSRF_EXEMPT_PATHS, parseCookieHeader, isCsrfExemptPath } from "./csrf";
import { getCsrfHeader } from "../client/src/lib/queryClient";

function run(opts: { method: string; path: string; cookie?: string; csrfHeader?: string }) {
  const headers: Record<string, string> = {};
  if (opts.cookie !== undefined) headers.cookie = opts.cookie;
  if (opts.csrfHeader !== undefined) headers["x-csrf-token"] = opts.csrfHeader;

  const req: any = { method: opts.method, path: opts.path, headers };

  let status = 0;
  let jsonBody: any = undefined;
  let nexted = false;
  const cookiesSet: Array<{ name: string; value: string; options: any }> = [];

  const res: any = {
    status(code: number) {
      status = code;
      return this;
    },
    json(body: any) {
      jsonBody = body;
      return this;
    },
    cookie(name: string, value: string, options: any) {
      cookiesSet.push({ name, value, options });
      return this;
    },
  };

  csrfMiddleware(req, res, () => {
    nexted = true;
  });

  return { status, jsonBody, nexted, cookiesSet };
}

test("GET with no existing csrf cookie sets one and calls next", () => {
  const { nexted, cookiesSet } = run({ method: "GET", path: "/portal/api/offices" });
  assert.equal(nexted, true);
  assert.equal(cookiesSet.length, 1);
  assert.equal(cookiesSet[0].name, "csrf");
  assert.match(cookiesSet[0].value, /^[0-9a-f]{64}$/);
  assert.equal(cookiesSet[0].options.httpOnly, false);
  assert.equal(cookiesSet[0].options.sameSite, "strict");
  assert.equal(cookiesSet[0].options.path, "/");
});

test("GET with an existing csrf cookie does not set a new one", () => {
  const { nexted, cookiesSet } = run({
    method: "GET",
    path: "/portal/api/offices",
    cookie: "csrf=abc123",
  });
  assert.equal(nexted, true);
  assert.equal(cookiesSet.length, 0);
});

test("POST with matching cookie and header calls next", () => {
  const token = "a".repeat(64);
  const { nexted, status } = run({
    method: "POST",
    path: "/portal/api/offices",
    cookie: `csrf=${token}`,
    csrfHeader: token,
  });
  assert.equal(nexted, true);
  assert.equal(status, 0);
});

test("POST with mismatched header returns 403", () => {
  const { nexted, status, jsonBody } = run({
    method: "POST",
    path: "/portal/api/offices",
    cookie: `csrf=${"a".repeat(64)}`,
    csrfHeader: "b".repeat(64),
  });
  assert.equal(nexted, false);
  assert.equal(status, 403);
  assert.deepEqual(jsonBody, { error: "Invalid CSRF token" });
});

test("POST with absent header returns 403", () => {
  const { nexted, status, jsonBody } = run({
    method: "POST",
    path: "/portal/api/offices",
    cookie: `csrf=${"a".repeat(64)}`,
  });
  assert.equal(nexted, false);
  assert.equal(status, 403);
  assert.deepEqual(jsonBody, { error: "Invalid CSRF token" });
});

test("POST with absent cookie returns 403 even with a header", () => {
  const { nexted, status } = run({
    method: "POST",
    path: "/portal/api/offices",
    csrfHeader: "a".repeat(64),
  });
  assert.equal(nexted, false);
  assert.equal(status, 403);
});

test("POST with different-length token strings returns 403 (no length-mismatch crash)", () => {
  const { nexted, status } = run({
    method: "POST",
    path: "/portal/api/offices",
    cookie: "csrf=short",
    csrfHeader: "a-much-longer-token-value",
  });
  assert.equal(nexted, false);
  assert.equal(status, 403);
});

test("exempt Stripe webhook path bypasses CSRF check on POST with no token", () => {
  const { nexted, status } = run({
    method: "POST",
    path: "/portal/api/webhooks/stripe",
  });
  assert.equal(nexted, true);
  assert.equal(status, 0);
});

test("exempt /license/v1/* prefix bypasses CSRF check", () => {
  const { nexted } = run({ method: "POST", path: "/license/v1/checkin" });
  assert.equal(nexted, true);
});

test("exempt /api/track (and /api/track/*) bypasses CSRF check", () => {
  assert.equal(run({ method: "GET", path: "/api/track" }).nexted, true);
  assert.equal(run({ method: "POST", path: "/api/track/abc123" }).nexted, true);
});

test("CSRF_EXEMPT_PATHS contains the expected exempt prefixes", () => {
  assert.ok(CSRF_EXEMPT_PATHS.includes("/license/v1/"));
  assert.ok(CSRF_EXEMPT_PATHS.includes("/api/track"));
  assert.ok(CSRF_EXEMPT_PATHS.includes("/portal/api/webhooks/stripe"));
});

test("isCsrfExemptPath / parseCookieHeader helpers behave as expected", () => {
  assert.equal(isCsrfExemptPath("/portal/api/offices"), false);
  assert.equal(isCsrfExemptPath("/license/v1/anything"), true);
  assert.deepEqual(parseCookieHeader(undefined), {});
  assert.deepEqual(parseCookieHeader("csrf=xyz; portal.sid=s%3Aabc"), {
    csrf: "xyz",
    "portal.sid": "s:abc",
  });
});

// ── client-side getCsrfHeader() ──────────────────────────────────────────

test("getCsrfHeader parses the csrf cookie value from a cookie string", () => {
  assert.deepEqual(getCsrfHeader("csrf=deadbeef"), { "x-csrf-token": "deadbeef" });
});

test("getCsrfHeader finds the csrf cookie among several", () => {
  assert.deepEqual(
    getCsrfHeader("portal.sid=s%3Aabc; csrf=deadbeef; other=1"),
    { "x-csrf-token": "deadbeef" },
  );
});

test("getCsrfHeader returns {} when the csrf cookie is absent", () => {
  assert.deepEqual(getCsrfHeader(""), {});
  assert.deepEqual(getCsrfHeader("portal.sid=s%3Aabc; other=1"), {});
});
