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
    try {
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
    } catch (err) {
      // This runs at module evaluation (before the server listens), so make the
      // failure diagnosable from the first log line.
      console.error(
        `[startup] Cloud SQL connector failed for ${src.instanceConnectionName} — ` +
          "check roles/cloudsql.client on the runtime SA, the sqladmin API, and VPC egress",
      );
      throw err;
    }
  }
  return new Pool({ connectionString: src.connectionString });
}

export const pool = await makePool();

// node-postgres emits 'error' on the pool when an idle client's backend
// connection dies (Cloud SQL maintenance, instance restarts); without a listener
// that event kills the process. The pool discards the broken client and dials a
// fresh one on next checkout, so logging is the correct handling.
pool.on("error", (err) => {
  console.error("[db] idle client error (connection will be replaced):", err.message);
});

export const db = drizzle(pool, { schema });
