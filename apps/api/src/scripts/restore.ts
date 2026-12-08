import path from "node:path";
import { loadEnv } from "../config/env.js";
import { restoreSqliteDatabase } from "../db/sqlite-specific/index.js";

const backupArg = process.argv[2];
if (!backupArg) {
  console.error("Usage: pnpm db:restore <path-to-backup.db>");
  process.exit(1);
}

const env = loadEnv();
const resolvedBackup = path.isAbsolute(backupArg)
  ? backupArg
  : path.resolve(process.cwd(), backupArg);

await restoreSqliteDatabase(resolvedBackup, env.DATABASE_PATH);
console.log(`Restored ${resolvedBackup} -> ${env.DATABASE_PATH}`);
