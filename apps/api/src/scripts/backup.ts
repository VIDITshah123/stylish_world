import path from "node:path";
import { loadEnv } from "../config/env.js";
import { openDatabase } from "../db/connection.js";
import { backupSqliteDatabase } from "../db/sqlite-specific/index.js";

const env = loadEnv();
const handle = await openDatabase(
  env.DATABASE_PATH,
  env.TURSO_DATABASE_URL,
  env.TURSO_AUTH_TOKEN,
);
try {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dest = path.join(env.BACKUP_DIR, `stylishworld-${stamp}.db`);
  const result = await backupSqliteDatabase(
    handle.sqlite,
    dest,
    handle.isRemoteTurso,
  );
  console.log(
    `Backup verified: ${result.path} (${result.sizeBytes} bytes, integrity=${result.integrity})`,
  );
} finally {
  handle.close();
}
