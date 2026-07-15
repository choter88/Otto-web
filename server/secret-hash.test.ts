import { test } from "node:test";
import assert from "node:assert/strict";
import { scrypt, randomBytes } from "crypto";
import { promisify } from "util";
import { hashSecret, verifySecret } from "./secret-hash";

const scryptAsync = promisify(scrypt);

async function legacyHash(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

test("verifySecret verifies a freshly hashed secret", async () => {
  const pw = "correct-horse-battery-staple";
  const hash = await hashSecret(pw);
  assert.equal(await verifySecret(pw, hash), true);
});

test("hashSecret output is prefixed with v2:", async () => {
  const hash = await hashSecret("some-password-123");
  assert.match(hash, /^v2:/);
});

test("verifySecret still verifies a legacy (unprefixed, Node-default-scrypt) hash", async () => {
  const pw = "legacy-password-456";
  const legacy = await legacyHash(pw);
  assert.equal(legacy.startsWith("v2:"), false);
  assert.equal(await verifySecret(pw, legacy), true);
});

test("verifySecret returns false for a wrong password against a v2 hash", async () => {
  const hash = await hashSecret("right-password");
  assert.equal(await verifySecret("wrong-password", hash), false);
});

test("verifySecret returns false for a wrong password against a legacy hash", async () => {
  const legacy = await legacyHash("right-password");
  assert.equal(await verifySecret("wrong-password", legacy), false);
});

test("a v2 hash does not verify a different password", async () => {
  const hashA = await hashSecret("password-a");
  assert.equal(await verifySecret("password-b", hashA), false);
});
