import { loadEnv } from "../config/env.js";
import { openDatabase } from "../db/connection.js";
import { runMigrations } from "../db/migrate.js";

const env = loadEnv();
const handle = await openDatabase(
  env.DATABASE_PATH,
  env.TURSO_DATABASE_URL,
  env.TURSO_AUTH_TOKEN,
);
try {
  const applied = await runMigrations(handle.sqlite);
  console.log(
    applied.length > 0
      ? `Applied migrations: ${applied.join(", ")}`
      : "Database schema is up to date.",
  );
} finally {
  handle.close();
}
