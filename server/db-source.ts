// Chooses HOW the app connects to Postgres, as a pure function so it can be unit-tested
// without opening a real connection. server/db.ts consumes the result.
export type DbSource =
  | {
      mode: "connector";
      instanceConnectionName: string;
      user?: string;
      password?: string;
      database?: string;
    }
  | { mode: "url"; connectionString: string };

export function chooseDbSource(env: NodeJS.ProcessEnv): DbSource {
  // Cloud Run: the Cloud SQL connector dials the private IP over verified mTLS.
  if (env.INSTANCE_CONNECTION_NAME) {
    return {
      mode: "connector",
      instanceConnectionName: env.INSTANCE_CONNECTION_NAME,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
    };
  }
  // Local dev / tests: plain connection string (unchanged behaviour).
  if (env.DATABASE_URL) {
    return { mode: "url", connectionString: env.DATABASE_URL };
  }
  throw new Error(
    "No database configured: set INSTANCE_CONNECTION_NAME (Cloud Run) or DATABASE_URL (local).",
  );
}
