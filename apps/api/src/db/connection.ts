import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  createClient,
  type Client,
  type InValue,
  type Transaction,
} from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema.js";

export type DbClient = LibSQLDatabase<typeof schema>;

export interface RunResult {
  changes: number;
  lastInsertRowid: number | bigint;
}

export interface SqlExecutor {
  get<T = Record<string, unknown>>(
    sql: string,
    ...args: unknown[]
  ): Promise<T | undefined>;
  all<T = Record<string, unknown>>(
    sql: string,
    ...args: unknown[]
  ): Promise<T[]>;
  run(sql: string, ...args: unknown[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
}

export interface DatabaseHandle {
  client: Client;
  sqlite: SqlExecutor;
  db: DbClient;
  isRemoteTurso: boolean;
  dbUrl: string;
  close: () => void;
}

function normalizeArgs(args: unknown[]): InValue[] {
  return args.map((v) => (v === undefined ? null : (v as InValue)));
}

function rowToObject<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === "length" && typeof v === "number" && Object.hasOwn(row, "0")) {
      continue;
    }
    out[k] = typeof v === "bigint" ? Number(v) : v;
  }
  return out as T;
}

function wrapRunner(
  target: Client | Transaction,
  rootClient: Client,
  insideTx: boolean,
): SqlExecutor {
  const executor: SqlExecutor = {
    async get<T = Record<string, unknown>>(
      sql: string,
      ...args: unknown[]
    ): Promise<T | undefined> {
      const res = await target.execute({ sql, args: normalizeArgs(args) });
      const first = res.rows[0] as unknown as
        Record<string, unknown> | undefined;
      return first ? rowToObject<T>(first) : undefined;
    },
    async all<T = Record<string, unknown>>(
      sql: string,
      ...args: unknown[]
    ): Promise<T[]> {
      const res = await target.execute({ sql, args: normalizeArgs(args) });
      return res.rows.map((r) =>
        rowToObject<T>(r as unknown as Record<string, unknown>),
      );
    },
    async run(sql: string, ...args: unknown[]): Promise<RunResult> {
      const res = await target.execute({ sql, args: normalizeArgs(args) });
      return {
        changes: res.rowsAffected,
        lastInsertRowid: res.lastInsertRowid ?? 0,
      };
    },
    async exec(sql: string): Promise<void> {
      await target.executeMultiple(sql);
    },
    async transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      if (insideTx) {
        return fn(executor);
      }
      const tx = await rootClient.transaction("write");
      const txExec = wrapRunner(tx, rootClient, true);
      try {
        const result = await fn(txExec);
        await tx.commit();
        return result;
      } catch (err) {
        try {
          await tx.rollback();
        } catch {
          // ignore rollback error on closed tx
        }
        throw err;
      }
    },
  };
  return executor;
}

export async function applyPragmas(
  sqlite: SqlExecutor,
  isRemoteTurso: boolean,
): Promise<void> {
  await sqlite.run("PRAGMA foreign_keys = ON");
  if (!isRemoteTurso) {
    await sqlite.run("PRAGMA journal_mode = WAL");
    await sqlite.run("PRAGMA synchronous = NORMAL");
    await sqlite.run("PRAGMA busy_timeout = 5000");
    await sqlite.run("PRAGMA temp_store = MEMORY");
    await sqlite.run("PRAGMA cache_size = -64000");
    await sqlite.run("PRAGMA wal_autocheckpoint = 1000");
  }
}

export async function openDatabase(
  dbPath: string,
  tursoUrl = "",
  tursoAuthToken = "",
): Promise<DatabaseHandle> {
  const trimmedTurso = tursoUrl.trim();
  const isRemoteTurso =
    trimmedTurso.length > 0 && !trimmedTurso.startsWith("file:");

  let dbUrl: string;
  if (trimmedTurso) {
    dbUrl = trimmedTurso;
  } else if (dbPath === ":memory:") {
    dbUrl = ":memory:";
  } else {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    dbUrl = pathToFileURL(dbPath).href;
  }

  const client = createClient({
    url: dbUrl,
    ...(tursoAuthToken ? { authToken: tursoAuthToken } : {}),
  });

  const sqlite = wrapRunner(client, client, false);
  await applyPragmas(sqlite, isRemoteTurso);
  const db = drizzle(client, { schema });

  return {
    client,
    sqlite,
    db,
    isRemoteTurso,
    dbUrl,
    close: () => {
      try {
        client.close();
      } catch {
        // ignore close error
      }
    },
  };
}
