import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mfaChallengeBody } from "../../client/src/portal/lib/mfa-code";

// The MFA enrollment UI is client-side; there is no browser test runner in this
// repo. The real logic (which API field a typed second factor belongs in) is a
// pure function and is tested directly; the rest is a wiring contract asserted
// against source (A6, 164.312(d)).

test("6-digit input is sent as a TOTP token", () => {
  assert.deepEqual(mfaChallengeBody("123456"), { token: "123456" });
  assert.deepEqual(mfaChallengeBody("  123456 "), { token: "123456" });
  assert.deepEqual(mfaChallengeBody("123 456"), { token: "123456" });
});

test("recovery codes are sent as recoveryCode, upper-cased", () => {
  assert.deepEqual(mfaChallengeBody("abcde-fghjk"), { recoveryCode: "ABCDE-FGHJK" });
  assert.deepEqual(mfaChallengeBody("ABCDE-FGHJK"), { recoveryCode: "ABCDE-FGHJK" });
});

test("non-TOTP digit strings are not mistaken for a token", () => {
  // Wrong length must not be sent as `token` — the server would reject it as a
  // bad code with no chance to match a recovery code.
  assert.deepEqual(mfaChallengeBody("12345"), { recoveryCode: "12345" });
  assert.deepEqual(mfaChallengeBody("1234567"), { recoveryCode: "1234567" });
});

test("empty input sends neither field", () => {
  assert.deepEqual(mfaChallengeBody(""), {});
  assert.deepEqual(mfaChallengeBody("   "), {});
});

test("the session endpoint exposes mfaEnabled and never the secret", () => {
  const src = readFileSync(new URL("./auth.ts", import.meta.url), "utf8");
  const start = src.indexOf('router.get("/session"');
  assert.ok(start > -1, "expected a GET /session route");
  // The response payload the browser actually receives.
  const payloadStart = src.indexOf("res.json({", start);
  const body = src
    .slice(payloadStart, src.indexOf("});", payloadStart))
    .replace(/^\s*\/\/.*$/gm, ""); // comments may name the fields they exclude
  assert.match(body, /mfaEnabled: !!user\.mfaEnabledAt/);
  assert.doesNotMatch(body, /mfaSecret|mfaRecoveryHashes/);
});

test("the security page drives the three MFA endpoints", () => {
  const src = readFileSync(
    new URL("../../client/src/portal/pages/portal-security.tsx", import.meta.url),
    "utf8",
  );
  for (const call of ['mfaPost("enroll")', 'mfaPost("verify-enroll"', 'mfaPost("disable"']) {
    assert.ok(src.includes(call), `security page should call ${call}`);
  }
  // Recovery codes are shown once, from the verify-enroll response — they must
  // never be re-fetched or persisted.
  assert.ok(src.includes("setRecoveryCodes(data.recoveryCodes)"));
  assert.doesNotMatch(src, /localStorage|sessionStorage/);
});

test("login re-submits credentials with the second factor", () => {
  const src = readFileSync(
    new URL("../../client/src/portal/pages/portal-auth.tsx", import.meta.url),
    "utf8",
  );
  assert.match(src, /result\?\.mfaRequired/);
  assert.match(src, /mfaChallenge \? mfaChallengeBody\(mfaCode\) : undefined/);
});
