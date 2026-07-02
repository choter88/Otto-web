import pkg from "pg";
const { Pool } = pkg;
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";
import { chooseDbSource } from "./db-source";

async function makePool() {
  const src = chooseDbSource(process.env);
  if (src.mode === "connector") {
    // Dynamically imported so local dev/tests never load the GCP connector package.
    const { Connector, IpAddressTypes } = await import("@google-cloud/cloud-sql-connector");
    const opts = await new Connector().getOptions({
      instanceConnectionName: src.instanceConnectionName,
      ipType: IpAddressTypes.PRIVATE,
    });
    return new Pool({
      ...opts,
      user: src.user,
      password: src.password,
      database: src.database,
      max: 5,
    });
  }
  return new Pool({ connectionString: src.connectionString });
}

export const pool = await makePool().catch((err): never => {
  // A rejected top-level await here would otherwise die as an opaque
  // unhandled rejection before the server ever logs anything.
  console.error("[db] failed to create pool (check DATABASE_URL / Cloud SQL connector env):", err);
  process.exit(1);
});

// node-postgres emits 'error' on the Pool when an idle client's backend
// connection dies (Cloud SQL maintenance, failovers, recycling). Without a
// listener that event crashes the process.
pool.on("error", (err) => {
  console.error("[db] idle client error (connection will be replaced):", err.message);
});
// ponytail: pool init stays top-level-await (runs before listen()); lazy-init
// it behind a promise if Cloud Run startup-probe timeouts ever show up.

export const db = drizzle(pool, { schema });
