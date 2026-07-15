// Enforces verified TLS (CA + hostname validated) on ad-hoc `DATABASE_URL` connections
// (local dev / drizzle-kit). The Cloud SQL connector path (server/db.ts, used when
// INSTANCE_CONNECTION_NAME is set) already does verified mTLS via
// @google-cloud/cloud-sql-connector and is untouched by this module.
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

const SSL_PARAM_KEYS = ["sslmode", "sslcert", "sslkey", "sslrootcert"];

export function poolSsl(connectionString?: string): false | { rejectUnauthorized: boolean } {
  if (process.env.PGSSL_DISABLE === "1") return false;
  if (connectionString && connectionString.includes("sslmode=disable")) return false;
  return { rejectUnauthorized: true };
}

/**
 * Removes ssl-related query params from a Postgres connection string so that an explicit
 * `ssl` option passed alongside it (e.g. `new Pool({ connectionString: stripSslParams(url),
 * ssl: poolSsl(url) })`) is the only thing that determines TLS behavior — see the pg
 * precedence gotcha above. Falls back to the original string when it isn't URL-shaped
 * (e.g. libpq keyword/value form, unix socket) rather than throwing.
 */
export function stripSslParams(connectionString: string): string {
  try {
    const url = new URL(connectionString);
    for (const key of SSL_PARAM_KEYS) url.searchParams.delete(key);
    return url.toString();
  } catch {
    return connectionString;
  }
}

/**
 * For callers that can only pass a connection string with no sibling `ssl` option
 * (drizzle-kit's `{ url }` dbCredentials shape — see the drizzle-kit gotcha above). Bakes
 * `sslmode=verify-full` into the string when poolSsl() would require verified TLS, which
 * makes pg's own connection-string parsing produce a verified ssl config even with no
 * explicit `ssl` option at the call site. Leaves the string untouched for the plaintext
 * escape hatch (PGSSL_DISABLE=1 / sslmode=disable) or when it isn't URL-shaped.
 */
export function connectionStringWithEnforcedSsl(connectionString: string): string {
  if (poolSsl(connectionString) === false) return connectionString;
  try {
    const url = new URL(connectionString);
    for (const key of SSL_PARAM_KEYS) url.searchParams.delete(key);
    url.searchParams.set("sslmode", "verify-full");
    return url.toString();
  } catch {
    return connectionString;
  }
}
