import test from "node:test";
import assert from "node:assert";
import { chooseDbSource } from "./db-source";

test("prefers the Cloud SQL connector when INSTANCE_CONNECTION_NAME is set", () => {
  const src = chooseDbSource({
    INSTANCE_CONNECTION_NAME: "otto-phi:us-central1:otto-postgres",
    DB_USER: "otto_app",
    DB_PASSWORD: "pw",
    DB_NAME: "otto",
    DATABASE_URL: "postgres://ignored", // present, but the connector wins
  } as unknown as NodeJS.ProcessEnv);
  assert.equal(src.mode, "connector");
  if (src.mode === "connector") {
    assert.equal(src.instanceConnectionName, "otto-phi:us-central1:otto-postgres");
    assert.equal(src.user, "otto_app");
    assert.equal(src.database, "otto");
  }
});

test("falls back to DATABASE_URL for local dev", () => {
  const src = chooseDbSource({
    DATABASE_URL: "postgres://localhost:5432/otto",
  } as unknown as NodeJS.ProcessEnv);
  assert.equal(src.mode, "url");
  if (src.mode === "url") assert.equal(src.connectionString, "postgres://localhost:5432/otto");
});

test("throws when neither is configured", () => {
  assert.throws(() => chooseDbSource({} as NodeJS.ProcessEnv), /No database configured/);
});
