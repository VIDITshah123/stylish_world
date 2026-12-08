import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";
import type { SqlExecutor } from "../connection.js";

/**
 * SQLite-specific features confined here (TRD §5.10):
 * - FTS5 virtual table and sync/search queries
 * - Append-only triggers
 * - Online backup (VACUUM INTO) & integrity check
 */

export async function syncProductToSearchIndex(
  sqlite: SqlExecutor,
  productId: string,
): Promise<void> {
  const row = await sqlite.get<{
    id: string;
    name: string;
    description: string | null;
    tags: string;
    status: string;
    brand_name: string;
    category_name: string;
    skus: string;
  }>(
    `SELECT p.id, p.name, p.description, p.tags, p.status,
            COALESCE(b.name, '') AS brand_name,
            COALESCE(c.name, '') AS category_name,
            COALESCE((SELECT group_concat(v.sku, ' ') FROM product_variants v WHERE v.product_id = p.id AND v.is_active = 1), '') AS skus
       FROM products p
       LEFT JOIN brands b ON b.id = p.brand_id
       LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.id = ?`,
    productId,
  );

  await sqlite.run(
    `DELETE FROM product_search WHERE product_id = ?`,
    productId,
  );

  if (!row || row.status !== "active") return;

  let tagsText = "";
  try {
    const parsed = JSON.parse(row.tags);
    if (Array.isArray(parsed)) tagsText = parsed.join(" ");
  } catch {
    tagsText = row.tags;
  }

  await sqlite.run(
    `INSERT INTO product_search (product_id, name, brand, category, tags, skus, description)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    row.id,
    row.name,
    row.brand_name,
    row.category_name,
    tagsText,
    row.skus,
    row.description ?? "",
  );
}

export async function rebuildSearchIndex(sqlite: SqlExecutor): Promise<void> {
  await sqlite.run(`DELETE FROM product_search`);
  const activeIds = await sqlite.all<{ id: string }>(
    `SELECT id FROM products WHERE status = 'active'`,
  );
  for (const { id } of activeIds) {
    await syncProductToSearchIndex(sqlite, id);
  }
}

export function buildFtsMatchQuery(rawQuery: string): string {
  const tokens = rawQuery
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 1)
    .slice(0, 8);
  if (tokens.length === 0) return "";
  return tokens.map((t) => `"${t}"*`).join(" ");
}

export async function searchProductIdsFts(
  sqlite: SqlExecutor,
  rawQuery: string,
  limit = 24,
): Promise<string[]> {
  const match = buildFtsMatchQuery(rawQuery);
  if (!match) return [];
  try {
    const rows = await sqlite.all<{ product_id: string }>(
      `SELECT product_id
         FROM product_search
        WHERE product_search MATCH ?
        ORDER BY bm25(product_search, 0.0, 10.0, 5.0, 4.0, 3.0, 8.0, 1.0)
        LIMIT ?`,
      match,
      limit,
    );
    return rows.map((r) => r.product_id);
  } catch {
    return [];
  }
}

export async function backupSqliteDatabase(
  sqlite: SqlExecutor,
  backupFilePath: string,
  isRemoteTurso = false,
): Promise<{
  ok: boolean;
  path: string;
  sizeBytes: number;
  integrity: string;
}> {
  if (isRemoteTurso) {
    // Remote Turso manages continuous point-in-time recovery snapshots natively
    const check = await sqlite.get<{ integrity_check: string }>(
      `PRAGMA integrity_check`,
    );
    return {
      ok: true,
      path: "turso-managed-pitr",
      sizeBytes: 0,
      integrity: check?.integrity_check ?? "ok",
    };
  }

  fs.mkdirSync(path.dirname(backupFilePath), { recursive: true });
  if (fs.existsSync(backupFilePath)) {
    fs.unlinkSync(backupFilePath);
  }
  const escaped = backupFilePath.replace(/'/g, "''");
  await sqlite.run(`VACUUM INTO '${escaped}'`);

  const checkClient = createClient({ url: pathToFileURL(backupFilePath).href });
  try {
    const res = await checkClient.execute(`PRAGMA integrity_check`);
    const integrity = String(
      (res.rows[0] as unknown as Record<string, unknown> | undefined)
        ?.integrity_check ?? "ok",
    );
    const stats = fs.statSync(backupFilePath);
    if (integrity !== "ok") {
      throw new Error(`Backup integrity check failed: ${integrity}`);
    }
    return {
      ok: true,
      path: backupFilePath,
      sizeBytes: stats.size,
      integrity,
    };
  } finally {
    checkClient.close();
  }
}

export async function restoreSqliteDatabase(
  backupFilePath: string,
  targetDbPath: string,
): Promise<void> {
  if (!fs.existsSync(backupFilePath)) {
    throw new Error(`Backup file not found: ${backupFilePath}`);
  }
  const verify = createClient({ url: pathToFileURL(backupFilePath).href });
  try {
    const res = await verify.execute(`PRAGMA integrity_check`);
    const integrity = String(
      (res.rows[0] as unknown as Record<string, unknown> | undefined)
        ?.integrity_check ?? "ok",
    );
    if (integrity !== "ok") {
      throw new Error(`Cannot restore corrupt backup: ${integrity}`);
    }
  } finally {
    verify.close();
  }
  fs.mkdirSync(path.dirname(targetDbPath), { recursive: true });
  for (const suffix of ["-wal", "-shm"]) {
    const sidecar = `${targetDbPath}${suffix}`;
    if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar);
  }
  fs.copyFileSync(backupFilePath, targetDbPath);
}
