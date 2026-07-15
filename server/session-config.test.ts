import { test } from "node:test";
import { strict as assert } from "node:assert";
import { sessionCookieOpts } from "./session-config";

test("sessionCookieOpts returns correct cookie options", () => {
  const maxAgeMs = 900000; // 15 minutes
  const opts = sessionCookieOpts(maxAgeMs);

  assert.equal(opts.sameSite, "strict", "sameSite should be 'strict'");
  assert.equal(opts.httpOnly, true, "httpOnly should be true");
  assert.equal(opts.maxAge, maxAgeMs, `maxAge should be ${maxAgeMs}`);
});

test("sessionCookieOpts secure is true in production", () => {
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const opts = sessionCookieOpts(900000);
    assert.equal(opts.secure, true, "secure should be true in production");
  } finally {
    process.env.NODE_ENV = oldEnv;
  }
});

test("sessionCookieOpts secure is false in non-production", () => {
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  try {
    const opts = sessionCookieOpts(900000);
    assert.equal(opts.secure, false, "secure should be false in development");
  } finally {
    process.env.NODE_ENV = oldEnv;
  }
});
