import { test } from "node:test";
import assert from "node:assert/strict";
import {
  generateTotpSecret,
  totpCode,
  verifyTotp,
  otpauthUrl,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyRecoveryCode,
} from "./mfa";

// RFC 6238 Appendix B test seed: the ASCII string "12345678901234567890",
// base32-encoded (our secrets are stored/entered as base32).
const RFC_SEED_B32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test("totpCode matches RFC 6238 Appendix B SHA1 vector at T=59 (counter=1)", () => {
  assert.equal(totpCode(RFC_SEED_B32, 59), "287082");
});

test("totpCode matches RFC 6238 Appendix B SHA1 vector at T=1111111109", () => {
  assert.equal(totpCode(RFC_SEED_B32, 1111111109), "081804");
});

// Extra RFC 6238 SHA1 rows, beyond the two required by the brief — free
// additional confidence that dynamic truncation/counter math is correct.
test("totpCode matches additional RFC 6238 SHA1 vectors", () => {
  assert.equal(totpCode(RFC_SEED_B32, 1111111111), "050471");
  assert.equal(totpCode(RFC_SEED_B32, 1234567890), "005924");
  assert.equal(totpCode(RFC_SEED_B32, 2000000000), "279037");
  assert.equal(totpCode(RFC_SEED_B32, 20000000000), "353130");
});

test("generateTotpSecret returns a base32 string decodable to 20 bytes", () => {
  const secret = generateTotpSecret();
  assert.match(secret, /^[A-Z2-7]+$/);
  // 20 bytes -> 32 base32 chars with no padding (20*8/5 = 32 exactly).
  assert.equal(secret.length, 32);
});

test("verifyTotp accepts the code for the current step", () => {
  const secret = generateTotpSecret();
  const now = Math.floor(Date.now() / 1000);
  const code = totpCode(secret, now);
  assert.equal(verifyTotp(secret, code, now), true);
});

test("verifyTotp rejects a wrong code", () => {
  const secret = generateTotpSecret();
  const now = Math.floor(Date.now() / 1000);
  const correct = totpCode(secret, now);
  const wrong = correct === "000000" ? "111111" : "000000";
  assert.equal(verifyTotp(secret, wrong, now), false);
});

test("verifyTotp accepts ±1 step of drift", () => {
  const secret = generateTotpSecret();
  const now = Math.floor(Date.now() / 1000);
  const prevStepCode = totpCode(secret, now - 30);
  const nextStepCode = totpCode(secret, now + 30);
  assert.equal(verifyTotp(secret, prevStepCode, now), true);
  assert.equal(verifyTotp(secret, nextStepCode, now), true);
});

test("verifyTotp rejects ±2 steps of drift", () => {
  const secret = generateTotpSecret();
  const now = Math.floor(Date.now() / 1000);
  const twoStepsBack = totpCode(secret, now - 60);
  const twoStepsForward = totpCode(secret, now + 60);
  assert.equal(verifyTotp(secret, twoStepsBack, now), false);
  assert.equal(verifyTotp(secret, twoStepsForward, now), false);
});

test("verifyTotp rejects malformed tokens", () => {
  const secret = generateTotpSecret();
  assert.equal(verifyTotp(secret, "", undefined), false);
  assert.equal(verifyTotp(secret, "12345", undefined), false);
  assert.equal(verifyTotp(secret, "abcdef", undefined), false);
});

test("generateRecoveryCodes returns n unique codes", () => {
  const codes = generateRecoveryCodes(10);
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
});

test("generateRecoveryCodes honors a custom count", () => {
  const codes = generateRecoveryCodes(3);
  assert.equal(codes.length, 3);
});

test("verifyRecoveryCode verifies a matching code and rejects a wrong one", () => {
  const [code] = generateRecoveryCodes(1);
  const hash = hashRecoveryCode(code);
  assert.equal(verifyRecoveryCode(code, hash), true);
  assert.equal(verifyRecoveryCode("WRONG-CODE1", hash), false);
});

test("verifyRecoveryCode is case-insensitive (normalizes like user typing)", () => {
  const [code] = generateRecoveryCodes(1);
  const hash = hashRecoveryCode(code);
  assert.equal(verifyRecoveryCode(code.toLowerCase(), hash), true);
});

test("otpauthUrl contains the secret and issuer", () => {
  const secret = generateTotpSecret();
  const url = otpauthUrl(secret, "user@example.com", "Otto");
  assert.match(url, /^otpauth:\/\/totp\//);
  assert.ok(url.includes(`secret=${secret}`));
  assert.ok(url.includes("issuer=Otto"));
  assert.ok(url.includes("user%40example.com") || url.includes("user@example.com"));
});
