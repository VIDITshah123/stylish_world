import { loadEnv } from "../config/env.js";
import { openDatabase } from "../db/connection.js";
import { runMigrations } from "../db/migrate.js";
import { seedDatabase } from "../db/seed/seed-data.js";

const env = loadEnv();
const handle = await openDatabase(
  env.DATABASE_PATH,
  env.TURSO_DATABASE_URL,
  env.TURSO_AUTH_TOKEN,
);
try {
  await runMigrations(handle.sqlite);
  await seedDatabase(handle.sqlite, {
    ownerEmail: env.OWNER_EMAIL,
    storeStateCode: env.STORE_STATE_CODE,
  });
  console.log("Database seeded successfully.");
} finally {
  handle.close();
}
