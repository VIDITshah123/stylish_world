import {
  getIndianFinancialYear,
  getIstDateString,
} from "@stylish-world/shared";
import type { SqlExecutor } from "../../db/connection.js";

async function nextCounterValue(
  sqlite: SqlExecutor,
  scope: string,
): Promise<number> {
  await sqlite.run(
    `INSERT INTO order_counters (scope, next_value) VALUES (?, 2)
     ON CONFLICT(scope) DO UPDATE SET next_value = next_value + 1`,
    scope,
  );
  const row = await sqlite.get<{ next_value: number }>(
    `SELECT next_value FROM order_counters WHERE scope = ?`,
    scope,
  );
  return (row?.next_value ?? 2) - 1;
}

export async function allocateOrderNumber(
  sqlite: SqlExecutor,
  prefix = "SW",
): Promise<string> {
  const istYear = getIstDateString().slice(0, 4);
  const seq = await nextCounterValue(sqlite, `order:${istYear}`);
  return `${prefix}-${istYear}-${String(seq).padStart(6, "0")}`;
}

export async function allocateInvoiceNumber(
  sqlite: SqlExecutor,
  prefix = "SW",
): Promise<{
  invoiceNo: string;
  invoiceDate: string;
}> {
  const nowIso = new Date().toISOString();
  const fy = getIndianFinancialYear(nowIso);
  const seq = await nextCounterValue(sqlite, `invoice:${fy}`);
  return {
    invoiceNo: `${prefix}/${fy}/${String(seq).padStart(6, "0")}`,
    invoiceDate: getIstDateString(nowIso),
  };
}
