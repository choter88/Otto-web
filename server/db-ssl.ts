// Enforces verified TLS (CA + hostname validated) on ad-hoc `DATABASE_URL` connections
// (local dev / drizzle-kit). The Cloud SQL connector path (server/db.ts, used when
// INSTANCE_CONNECTION_NAME is set) already does verified mTLS via
// @google-cloud/cloud-sql-connector and is untouched by this module.
//
// --- local-dev note ---
// Because verified TLS is now the default for the DATABASE_URL path, pointing local dev
// at a non-TLS Postgres requires an explicit escape hatch: set `PGSSL_DISABLE=1` or add
// `?sslmode=disable` to DATABASE_URL. This used to be zero-config.
//
// --- pg precedence gotcha (verified against the installed pg@8.13.1) ---
// `new Pool({ connectionString, ssl })` does NOT let the explicit `ssl` option win
// outright. `pg`'s ConnectionParameters constructor (node_modules/pg/lib/
// connection-parameters.js) does:
//   config = Object.assign({}, config, parse(config.connectionString))
//   this.ssl = typeof config.ssl === 'undefined' ? readSSLConfigFromEnvironment() : config.ssl
// i.e. it re-parses `connectionString` and merges the result OVER the caller's config.
// `pg-connection-string`'s parse() only sets a `ssl` key on its return value when the
// string itself contains an sslmode/sslcert/sslkey/sslrootcert param — but when it does,
// that parsed `ssl` clobbers whatever explicit `ssl` option we passed. Concretely: a
// connection string carrying `sslmode=no-verify` silently downgrades an explicit
// `ssl: { rejectUnauthorized: true }` back to `{ rejectUnauthorized: false }`. Verified
// with pg's real ConnectionParameters class in server/db-ssl.test.ts. The fix is to strip
// the ssl-related params from the string before handing it to `Pool`, so parse() never
// produces a competing `ssl` key and our explicit option is the only one in play.
//
// --- drizzle-kit gotcha (verified against the installed drizzle-kit@0.31.4) ---
// drizzle-kit's postgres `dbCredentials` shape is a union: `{ host, ..., ssl }` OR
// `{ url }` — the TypeScript type (node_modules/drizzle-kit/index-BAUrj6Ib.d.ts) has no
// `ssl` member on the `{ url }` branch, and at runtime drizzle-kit's own zod validation
// (node_modules/drizzle-kit/bin.cjs, postgresCredentials) silently strips an `ssl` key
// passed alongside `url` (non-strict object schema). Its `push` implementation then
// builds the pool as `"url" in credentials ? new pg.Pool({ connectionString: credentials.url,
// max: 1 }) : new pg.Pool({ ...credentials, ssl, max: 1 })` — the `ssl` field is only
// read on the discrete host/port/user/... branch, never the url branch. So passing an
// `ssl` field next to `url` in drizzle.config.ts's dbCredentials would be a silent no-op
// (and a type error). The connection string is therefore the only lever that actually
// reaches pg on that path — connectionStringWithEnforcedSsl bakes the verified-TLS intent
// directly into the string instead.

// `pg-connection-string` is the exact parser `pg` itself uses internally (see the pg
// precedence gotcha above) — using it here, instead of `new URL()` or a raw substring
// search, guarantees our sslmode detection has the same leniency as pg's own parsing.
// Imported via default-import-then-destructure (like `pg` in server/db.ts) because the
// package is CJS and its `module.exports = parse` shape isn't picked up as a named ESM
// export by Node's cjs-module-lexer.
import pgConnectionStringPkg from "pg-connection-string";
const { parse: parsePgConnectionString } = pgConnectionStringPkg;

const SSL_PARAM_KEYS = ["sslmode", "sslcert", "sslkey", "sslrootcert", "ssl"];

export function poolSsl(connectionString?: string): false | { rejectUnauthorized: boolean } {
  if (process.env.PGSSL_DISABLE === "1") return false;
  // parsePgConnectionString().ssl is `false` only when the string carries an actual
  // sslmode=disable (or bare ssl=0) query/keyword param — never for that literal text
  // merely appearing inside e.g. a PASSWORD or db name (`new URL()`-based userinfo/path
  // parsing doesn't treat those as query params), unlike a raw `.includes()` check.
  if (connectionString && parsePgConnectionString(connectionString).ssl === false) return false;
  return { rejectUnauthorized: true };
}

/**
 * Splits a connection string into the part before its query string and a parsed
 * URLSearchParams for the rest. Never throws — unlike `new URL()`, which rejects valid
 * libpq forms pg itself accepts, e.g. the unix-socket
 * `postgres://user:pass@/db?host=/var/run/postgresql&sslmode=no-verify` form (an empty
 * authority between `@` and `/` is not a valid WHATWG URL, though pg-connection-string
 * parses it fine via a dummy-host fallback). Extracting query params by splitting on the
 * first `?` doesn't require validating the authority, so it works even where `new URL()`
 * would throw.
 */
function splitQuery(connectionString: string): { base: string; query: URLSearchParams } {
  const qIndex = connectionString.indexOf("?");
  if (qIndex === -1) return { base: connectionString, query: new URLSearchParams() };
  return {
    base: connectionString.slice(0, qIndex),
    query: new URLSearchParams(connectionString.slice(qIndex + 1)),
  };
}

/** True when pg-connection-string — the same parser pg uses internally — still sees any
 * ssl-related config in the string. Used as an authoritative post-strip check: if this
 * ever disagrees with our own stripping, something about the input shape wasn't
 * anticipated, and stripSslParams throws rather than silently returning an
 * under-stripped string (see the "never silently downgrade" note below). */
function hasSslConfig(connectionString: string): boolean {
  return parsePgConnectionString(connectionString).ssl !== undefined;
}

/**
 * Removes ssl-related query params from a Postgres connection string so that an explicit
 * `ssl` option passed alongside it (e.g. `new Pool({ connectionString: stripSslParams(url),
 * ssl: poolSsl(url) })`) is the only thing that determines TLS behavior — see the pg
 * precedence gotcha above. Operates on the query string only (see splitQuery), so it
 * never falls back to returning the original, unstripped string just because the string
 * as a whole isn't `new URL()`-parseable — doing that would silently re-open the TLS
 * downgrade for valid-but-URL-unparseable forms (e.g. the unix-socket form above). As a
 * belt-and-suspenders check, it throws instead of returning a string that
 * pg-connection-string — pg's own parser — still sees ssl config in.
 */
export function stripSslParams(connectionString: string): string {
  const { base, query } = splitQuery(connectionString);
  for (const key of SSL_PARAM_KEYS) query.delete(key);
  const qs = query.toString();
  const stripped = qs ? `${base}?${qs}` : base;
  if (hasSslConfig(stripped)) {
    throw new Error(
      "db-ssl: stripSslParams could not confirm all ssl-related params were removed from " +
        "the connection string; refusing to silently risk a TLS downgrade",
    );
  }
  return stripped;
}

/**
 * For callers that can only pass a connection string with no sibling `ssl` option
 * (drizzle-kit's `{ url }` dbCredentials shape — see the drizzle-kit gotcha above). Bakes
 * `sslmode=verify-full` into the string when poolSsl() would require verified TLS, which
 * makes pg's own connection-string parsing produce a verified ssl config even with no
 * explicit `ssl` option at the call site. Leaves the string untouched for the plaintext
 * escape hatch (PGSSL_DISABLE=1 / sslmode=disable). Like stripSslParams, this operates on
 * the query string only and never silently falls back to an unmodified, potentially
 * downgrade-able string just because the string isn't `new URL()`-parseable.
 */
export function connectionStringWithEnforcedSsl(connectionString: string): string {
  if (poolSsl(connectionString) === false) return connectionString;
  const { base, query } = splitQuery(connectionString);
  for (const key of SSL_PARAM_KEYS) query.delete(key);
  query.set("sslmode", "verify-full");
  return `${base}?${query.toString()}`;
}
