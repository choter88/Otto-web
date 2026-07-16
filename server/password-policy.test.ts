import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { validatePasswordComplexity } from "./password-policy";

const __dirname = dirname(fileURLToPath(import.meta.url));

test("validatePasswordComplexity rejects a short password", () => {
  const result = validatePasswordComplexity("short");
  assert.equal(result.valid, false);
  assert.ok(result.errors.length > 0);
});

test("validatePasswordComplexity accepts a 12-char complex password", () => {
  const result = validatePasswordComplexity("Abcdef1!ghij");
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("validatePasswordComplexity rejects a 12-char password with no special character", () => {
  const result = validatePasswordComplexity("Abcdefgh1234");
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.toLowerCase().includes("special character")));
});

// Source assertions: confirm the rate limiting and password-policy wiring
// described in A2 actually landed in the relevant files, without requiring
// a live DB connection (checkRateLimit is DB-backed).

function readSource(relativePath: string): string {
  return readFileSync(join(__dirname, relativePath), "utf8");
}

test("server/auth.ts rate-limits POST /api/login via checkRateLimit", () => {
  const source = readSource("auth.ts");
  assert.match(source, /checkRateLimit/);
  assert.match(source, /app\.post\(\s*"\/api\/login"\s*,\s*loginRateLimit/);
});

test("server/auth.ts rate-limits POST /api/register via checkRateLimit", () => {
  const source = readSource("auth.ts");
  const registerHandlerIndex = source.indexOf('app.post("/api/register"');
  assert.ok(registerHandlerIndex >= 0, "expected an /api/register handler");
  const registerHandlerBody = source.slice(registerHandlerIndex, registerHandlerIndex + 400);
  assert.match(registerHandlerBody, /checkRateLimit/);
});

test("server/portal/auth.ts enforces validatePasswordComplexity on signup and reset", () => {
  const source = readSource("portal/auth.ts");
  assert.match(source, /import\s*\{\s*validatePasswordComplexity\s*\}\s*from\s*"\.\.\/password-policy"/);
  // Used at least three times: /signup, /signup-and-checkout, /reset-password.
  const usages = source.match(/validatePasswordComplexity\(/g) || [];
  assert.ok(usages.length >= 3, `expected validatePasswordComplexity to be called at multiple handlers, found ${usages.length}`);
});
