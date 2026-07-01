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

export const pool = await makePool();
export const db = drizzle(pool, { schema });
