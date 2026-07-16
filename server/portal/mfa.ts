import { randomBytes, randomInt, createHmac, createHash, timingSafeEqual } from "crypto";

// ─────────────────────────────────────────────────────────────────────────
// Portal TOTP MFA (A6, 164.312(d))
//
// Hand-rolled RFC 6238 TOTP (HMAC-SHA1, 6 digits, 30s step, T0=0) using only
// Node's built-in `crypto` — no otplib / speakeasy dependency. Verified
// against the RFC 6238 Appendix B SHA1 test vectors in mfa.test.ts.
// ─────────────────────────────────────────────────────────────────────────

const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_DRIFT_STEPS = 1; // accept current step ±1 (±30s of clock/network drift)

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** RFC 4648 base32 encode (no padding) — authenticator apps expect this for secrets. */
function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/** RFC 4648 base32 decode (tolerates padding, whitespace, lowercase). */
function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Generate a new TOTP secret: 20 random bytes (160 bits), base32-encoded. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/**
 * RFC 6238 TOTP code for the given time (defaults to now).
 * `forTime` is in seconds since epoch (matches the RFC's T parameter units).
 */
export function totpCode(secretBase32: string, forTime?: number): string {
  const timeSeconds = forTime ?? Math.floor(Date.now() / 1000);
  const counter = Math.floor(timeSeconds / TOTP_STEP_SECONDS);

  const counterBuf = Buffer.alloc(8);
  // Counter is a 64-bit big-endian integer; write the low 32 bits (plenty
  // of headroom — this doesn't overflow until the year ~292,277,026,596).
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const key = base32Decode(secretBase32);
  const hmac = createHmac("sha1", key).update(counterBuf).digest();

  // Dynamic truncation (RFC 4226 §5.3).
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const code = (binCode % 10 ** TOTP_DIGITS).toString().padStart(TOTP_DIGITS, "0");
  return code;
}

/** Constant-time string compare (avoids leaking length via early-exit `===`). */
function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    // Still do a timingSafeEqual against a same-length buffer so this branch
    // doesn't short-circuit meaningfully faster than the equal-length path.
    timingSafeEqual(bufA, bufA);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/**
 * Verify a submitted TOTP token against the current time step, tolerating
 * ±1 step (±30s) of clock/network drift.
 */
export function verifyTotp(secretBase32: string, token: string, forTime?: number): boolean {
  if (!token || !/^\d{6}$/.test(token)) return false;
  const timeSeconds = forTime ?? Math.floor(Date.now() / 1000);

  for (let stepOffset = -TOTP_DRIFT_STEPS; stepOffset <= TOTP_DRIFT_STEPS; stepOffset++) {
    const candidateTime = timeSeconds + stepOffset * TOTP_STEP_SECONDS;
    const expected = totpCode(secretBase32, candidateTime);
    if (constantTimeEqual(expected, token)) return true;
  }
  return false;
}

/** `otpauth://` URL for QR-code enrollment in authenticator apps. */
export function otpauthUrl(secretBase32: string, account: string, issuer = "Otto"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

const RECOVERY_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I — human-typeable
const RECOVERY_CODE_GROUP_LEN = 5;

function randomRecoveryCode(): string {
  let out = "";
  for (let i = 0; i < RECOVERY_CODE_GROUP_LEN * 2; i++) {
    if (i === RECOVERY_CODE_GROUP_LEN) out += "-";
    out += RECOVERY_CODE_ALPHABET[randomInt(RECOVERY_CODE_ALPHABET.length)];
  }
  return out;
}

/** Generate `n` unique, human-typeable one-time recovery codes (plaintext — show once). */
export function generateRecoveryCodes(n = 10): string[] {
  const codes = new Set<string>();
  while (codes.size < n) {
    codes.add(randomRecoveryCode());
  }
  return Array.from(codes);
}

function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase();
}

/** Hash a recovery code for storage (never store plaintext). */
export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(normalizeRecoveryCode(code)).digest("hex");
}

/** Verify a submitted recovery code against a stored hash. */
export function verifyRecoveryCode(code: string, hash: string): boolean {
  const candidate = hashRecoveryCode(code);
  return constantTimeEqual(candidate, hash);
}
