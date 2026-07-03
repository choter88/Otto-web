import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Retired positioning (HIPAA/cloud pivot) + removed /demo surface must not
// reappear in prospect- or crawler-facing sources.
const BANNED: RegExp[] = [
  /runs locally/i,
  /local-first/i,
  /never leaves/i,
  /LAN[- ]only/i,
  /stays on (the practice|your)/i,
  /stored locally/i,
  /PHI lives entirely/i,
  /local network/i,
  /office computer/i,
  /portal\/demo/,
];

const FILES = [
  "client/public/llms.txt",
  "client/public/sitemap.xml",
  "server/vite.ts",
  "client/src/portal/pages/portal-auth.tsx",
  "client/src/portal/pages/portal-landing.tsx",
];

for (const f of FILES) {
  test(`no retired positioning in ${f}`, () => {
    const text = readFileSync(f, "utf8");
    for (const re of BANNED) {
      assert.ok(!re.test(text), `${f} matches banned pattern ${re}`);
    }
  });
}
