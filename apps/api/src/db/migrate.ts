import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { SqlExecutor } from "./connection.js";

const migrateModuleDir = path.dirname(fileURLToPath(import.meta.url));

function resolveMigrationsDir(customDir?: string): string {
  if (customDir) return customDir;
  const candidates = [
    path.join(migrateModuleDir, "migrations"),
    path.resolve(process.cwd(), "apps/api/src/db/migrations"),
    path.resolve(process.cwd(), "src/db/migrations"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0]!;
}

export async function runMigrations(
  sqlite: SqlExecutor,
  migrationsDir?: string,
): Promise<string[]> {
  const dir = resolveMigrationsDir(migrationsDir);
  await sqlite.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `);

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const existingRows = await sqlite.all<{ name: string }>(
    `SELECT name FROM _migrations`,
  );
  const applied = new Set(existingRows.map((r) => r.name));

  const newlyApplied: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sqlText = fs.readFileSync(path.join(dir, file), "utf8");
    await sqlite.transaction(async (tx) => {
      await tx.exec(sqlText);
      await tx.run(`INSERT INTO _migrations (name) VALUES (?)`, file);
    });
    newlyApplied.push(file);
  }
  return newlyApplied;
}
