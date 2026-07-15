import test from "node:test";
import assert from "node:assert";
import pkg from "pg";
import { poolSsl, stripSslParams, connectionStringWithEnforcedSsl } from "./db-ssl";

const { Pool, Client } = pkg;

// `pg.Pool`'s own `.options` is just a shallow copy of whatever we passed in — the
// connectionString-vs-explicit-ssl merge only happens inside `pg.Client`'s constructor
// (`new ConnectionParameters(config)`), which does NOT open a socket. Using `Client` here
// lets these tests observe pg's real merged ssl config without a network connection.
function mergedSsl(config: ConstructorParameters<typeof Client>[0]) {
  return new Client(config).connectionParameters.ssl;
}

test("poolSsl() defaults to verified TLS", () => {
  delete process.env.PGSSL_DISABLE;
  assert.deepEqual(poolSsl("postgres://user:pass@host:5432/db"), { rejectUnauthorized: true });
  assert.deepEqual(poolSsl(), { rejectUnauthorized: true });
});

test("poolSsl() returns false when PGSSL_DISABLE=1", () => {
  process.env.PGSSL_DISABLE = "1";
  try {
    assert.equal(poolSsl("postgres://user:pass@host:5432/db"), false);
  } finally {
    delete process.env.PGSSL_DISABLE;
  }
});

test("poolSsl() returns false when the string contains sslmode=disable", () => {
  delete process.env.PGSSL_DISABLE;
  assert.equal(poolSsl("postgres://user:pass@host:5432/db?sslmode=disable"), false);
});

test("poolSsl() cannot be downgraded by sslmode=no-verify in the string", () => {
  delete process.env.PGSSL_DISABLE;
  assert.deepEqual(poolSsl("postgres://user:pass@host:5432/db?sslmode=no-verify"), {
    rejectUnauthorized: true,
  });
});

// Regression: poolSsl() must treat "sslmode=disable" as an actual query parameter, not a
// raw substring — a PASSWORD (or db name) that merely contains that literal text must not
// silently disable TLS. Parsed with pg-connection-string (the same parser pg itself uses),
// which correctly scopes query-param parsing to the query string, not the whole string.
test("poolSsl() is not fooled by \"sslmode=disable\" embedded in the PASSWORD (not a query param)", () => {
  delete process.env.PGSSL_DISABLE;
  assert.deepEqual(poolSsl("postgres://user:Tsslmode=disableXyz@host/db"), {
    rejectUnauthorized: true,
  });
});

// --- pg precedence gotcha: an explicit `ssl` option passed to `new Pool()` does NOT
// automatically win over a `sslmode` embedded in `connectionString` — pg's
// ConnectionParameters re-parses the string and merges the result OVER the caller's
// explicit `ssl`, so `sslmode=no-verify` silently downgrades `{rejectUnauthorized:true}`
// back to `{rejectUnauthorized:false}` unless the string's ssl params are stripped first.
// These tests exercise `stripSslParams` against pg's real ConnectionParameters class to
// prove the downgrade is closed, not just assert our own string-manipulation logic.

test("stripSslParams removes sslmode so an explicit ssl option is not overridden by pg", () => {
  const raw = "postgres://user:pass@host:5432/db?sslmode=no-verify";

  // Without stripping: pg's own merge logic clobbers our explicit ssl option.
  assert.deepEqual(mergedSsl({ connectionString: raw, ssl: { rejectUnauthorized: true } }), {
    rejectUnauthorized: false,
  });

  // With stripping: our explicit ssl option is the only one pg sees.
  assert.deepEqual(
    mergedSsl({ connectionString: stripSslParams(raw), ssl: { rejectUnauthorized: true } }),
    { rejectUnauthorized: true },
  );
});

test("stripSslParams leaves plain connection strings unchanged", () => {
  const raw = "postgres://user:pass@host:5432/db";
  assert.equal(stripSslParams(raw), raw);
});

test("stripSslParams leaves a non-URL-shaped string with no ssl params unchanged", () => {
  const raw = "host=/var/run/postgresql dbname=otto";
  assert.equal(stripSslParams(raw), raw);
});

// Regression: stripSslParams/connectionStringWithEnforcedSsl must NOT fall back to the
// unstripped string just because `new URL()` throws. `new URL()` throws on this valid
// libpq unix-socket form (empty authority between `@` and `/`) even though pg's own
// parser (pg-connection-string, via a dummy-host fallback) and pg's real Pool/Client
// handle it fine — so a naive try/catch-and-return-original would leave sslmode=no-verify
// in place and pg would silently downgrade to `{ rejectUnauthorized: false }`.
test("unix-socket connection string: sslmode=no-verify is stripped/neutralized, not silently kept", () => {
  delete process.env.PGSSL_DISABLE;
  const raw = "postgres://user:pass@/db?host=/var/run/postgresql&sslmode=no-verify";

  // new URL() genuinely can't parse this (sanity check the premise of the regression).
  assert.throws(() => new URL(raw));

  // poolSsl() is not downgraded by the embedded sslmode=no-verify.
  assert.deepEqual(poolSsl(raw), { rejectUnauthorized: true });

  // stripSslParams actually removes sslmode rather than returning `raw` unchanged.
  const stripped = stripSslParams(raw);
  assert.ok(!stripped.includes("sslmode"), `expected sslmode to be stripped, got: ${stripped}`);

  // End-to-end against pg's real ConnectionParameters merge logic: verified TLS wins.
  assert.deepEqual(mergedSsl({ connectionString: stripped, ssl: poolSsl(raw) }), {
    rejectUnauthorized: true,
  });

  // connectionStringWithEnforcedSsl (the url-only drizzle-kit path) also lands on
  // verified TLS with no explicit `ssl` option passed at the call site.
  const enforcedSsl = mergedSsl({ connectionString: connectionStringWithEnforcedSsl(raw) });
  assert.notEqual(enforcedSsl, false);
  assert.notEqual((enforcedSsl as { rejectUnauthorized?: boolean }).rejectUnauthorized, false);
});

// --- drizzle-kit gotcha: drizzle-kit's postgres `{ url }` dbCredentials branch builds
// its pg.Pool as `new pg.Pool({ connectionString: credentials.url, max: 1 })` and does
// NOT forward a sibling `ssl` field at all when `url` is present (verified against the
// installed drizzle-kit's bin.cjs and its dbCredentials TypeScript union, which has no
// `ssl` member alongside `url`). connectionStringWithEnforcedSsl bakes the verified-TLS
// intent into the string itself, which is the only lever that path actually reads.

test("connectionStringWithEnforcedSsl forces verified TLS via the string alone", () => {
  const raw = "postgres://user:pass@host:5432/db?sslmode=no-verify";
  const enforced = connectionStringWithEnforcedSsl(raw);

  // No explicit `ssl` option passed at all (mirrors drizzle-kit's url-only Pool call) —
  // pg still ends up with a verified-TLS-shaped ssl config because sslmode=verify-full
  // is baked into the string.
  const ssl = mergedSsl({ connectionString: enforced });
  assert.notEqual(ssl, false);
  assert.notEqual(ssl, undefined);
  assert.notEqual((ssl as { rejectUnauthorized?: boolean }).rejectUnauthorized, false);
});

test("connectionStringWithEnforcedSsl leaves the string alone when PGSSL_DISABLE=1", () => {
  process.env.PGSSL_DISABLE = "1";
  try {
    const raw = "postgres://user:pass@host:5432/db";
    assert.equal(connectionStringWithEnforcedSsl(raw), raw);
  } finally {
    delete process.env.PGSSL_DISABLE;
  }
});

test("connectionStringWithEnforcedSsl leaves sslmode=disable strings alone", () => {
  delete process.env.PGSSL_DISABLE;
  const raw = "postgres://user:pass@host:5432/db?sslmode=disable";
  assert.equal(connectionStringWithEnforcedSsl(raw), raw);
});

// --- Behavioral proof (per work item): a plaintext connection against a require-ssl DB
// must actually fail. Skipped when TEST_DATABASE_URL is unset so CI doesn't need a live
// require-ssl database; mirrors the skip pattern in db-source.test.ts /
// desktop-claims.integration.test.ts.

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  test("ssl:false rejects against a require-ssl database (skipped, TEST_DATABASE_URL unset)", {
    skip: "set TEST_DATABASE_URL to a require-ssl Postgres instance to run this behavioral proof",
  }, () => {});
} else {
  test("ssl:false rejects against a require-ssl database", async () => {
    const insecurePool = new Pool({ connectionString: testDatabaseUrl, ssl: false });
    try {
      await assert.rejects(() => insecurePool.query("select 1"));
    } finally {
      await insecurePool.end().catch(() => {});
    }
  });
}
