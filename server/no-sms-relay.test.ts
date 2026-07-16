import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// D13 minimum-necessary (164.502(b)): the free-form /api/sms/send relay had
// zero callers (client/ never invoked it — only /api/sms/opt-in is called,
// from sms-opt-in.tsx) and let ANY message body reach Twilio, bypassing the
// vetted, PHI-minimized templates. It was removed; this guards against it
// being re-registered without a deliberate review.
test("server/routes.ts no longer registers POST /api/sms/send", () => {
  const text = readFileSync("server/routes.ts", "utf8");
  assert.ok(!text.includes("/api/sms/send"), "server/routes.ts must not register /api/sms/send");
});
