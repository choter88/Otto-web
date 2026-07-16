import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// E16: scripts/scan-secrets.sh greps the TRACKED working tree for secret
// patterns and exits nonzero on a real hit. These tests exercise the scan
// logic against isolated fixture directories (passed as an explicit path
// argument) rather than the repo itself, so they don't depend on — or
// perturb — what's actually tracked.
const SCRIPT_PATH = join(process.cwd(), "scripts", "scan-secrets.sh");

function runScan(targetDir: string) {
  return spawnSync("bash", [SCRIPT_PATH, targetDir], { encoding: "utf8" });
}

test("scan-secrets.sh exits nonzero when a fixture contains a live-looking secret", () => {
  const dir = mkdtempSync(join(tmpdir(), "scan-secrets-dirty-"));
  try {
    // Built via concatenation so this test file's own source never contains
    // the full pattern as one contiguous token (which would trip a repo-wide
    // scan of the tracked tree, including this test file).
    const fakeStripeKey = "sk_live_" + "4242424242424242424242424242424242";
    writeFileSync(join(dir, "leaked.env"), `STRIPE_SECRET_KEY=${fakeStripeKey}\n`);

    const result = runScan(dir);
    assert.notEqual(result.status, 0, `expected nonzero exit, got ${result.status}: ${result.stdout}`);
    assert.match(result.stdout, /stripe-live-key/);
    // Must never print the actual secret value.
    assert.doesNotMatch(result.stdout, new RegExp(fakeStripeKey));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("scan-secrets.sh exits zero on a clean fixture with only benign near-hits", () => {
  const dir = mkdtempSync(join(tmpdir(), "scan-secrets-clean-"));
  try {
    // Mirrors the real near-hits the audit found: a bare prefix check with
    // no trailing key material, and a local-only placeholder DB URL.
    writeFileSync(
      join(dir, "billing.ts"),
      'const isLive = liveKey.startsWith("sk_live_") || liveKey.startsWith("rk_live_");\n',
    );
    writeFileSync(
      join(dir, "package.json"),
      '{ "scripts": { "test": "DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres tsx --test" } }\n',
    );

    const result = runScan(dir);
    assert.equal(result.status, 0, `expected zero exit, got ${result.status}: ${result.stdout}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
