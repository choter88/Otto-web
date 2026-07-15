import { defineConfig } from "drizzle-kit";
import { connectionStringWithEnforcedSsl } from "./server/db-ssl";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    // drizzle-kit's postgres `{ url }` dbCredentials branch has no `ssl` field (neither
    // at the type level nor at runtime — see server/db-ssl.ts) and builds its pool as
    // `new pg.Pool({ connectionString: credentials.url, max: 1 })`, so the connection
    // string is the only lever that reaches pg here. Bake the verified-TLS intent into
    // the string itself rather than passing an `ssl` field, which would be a no-op.
    url: connectionStringWithEnforcedSsl(process.env.DATABASE_URL),
  },
});
