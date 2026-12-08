import path from "node:path";
import cron from "node-cron";
import type { Env } from "../config/env.js";
import type { SqlExecutor } from "../db/connection.js";
import { backupSqliteDatabase } from "../db/sqlite-specific/index.js";
import type { Mailer } from "../integrations/mailer/mailer.js";
import type { PaymentProvider } from "../integrations/razorpay/provider.js";
import { newId } from "../lib/ids.js";
import type { Logger } from "../lib/logger.js";
import { confirmPrepaidOrderInTx } from "../modules/checkout/routes.js";
import {
  addIstDays,
  getTodayIst,
  rebuildDailyMetricsForDays,
} from "../modules/finance/service.js";
import { InventoryService } from "../modules/inventory/service.js";
import {
  createAdminNotification,
  processOutboxBatch,
} from "../modules/notifications/outbox.js";

export interface JobContext {
  sqlite: SqlExecutor;
  env: Env;
  logger: Logger;
  mailer: Mailer;
  paymentProvider: PaymentProvider;
}

export async function runWithJobLock(
  sqlite: SqlExecutor,
  jobName: string,
  ttlSeconds: number,
  fn: () => Promise<void> | void,
): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const untilIso = new Date(Date.now() + ttlSeconds * 1000).toISOString();

  const existing = await sqlite.get<{ locked_until: string }>(
    `SELECT locked_until FROM job_locks WHERE job_name = ?`,
    jobName,
  );

  if (existing && existing.locked_until > nowIso) {
    return false;
  }

  await sqlite.run(
    `INSERT INTO job_locks (job_name, locked_until, last_run_at, last_status)
     VALUES (?, ?, ?, 'running')
     ON CONFLICT(job_name) DO UPDATE SET locked_until = excluded.locked_until, last_run_at = excluded.last_run_at, last_status = 'running'`,
    jobName,
    untilIso,
    nowIso,
  );

  try {
    await fn();
    await sqlite.run(
      `UPDATE job_locks SET locked_until = ?, last_status = 'ok', last_error = NULL WHERE job_name = ?`,
      new Date().toISOString(),
      jobName,
    );
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await sqlite.run(
      `UPDATE job_locks SET locked_until = ?, last_status = 'error', last_error = ? WHERE job_name = ?`,
      new Date().toISOString(),
      msg,
      jobName,
    );
    throw err;
  }
}

export async function reconcilePendingPayments(
  ctx: JobContext,
): Promise<number> {
  const cutoffIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const stuck = await ctx.sqlite.all<{
    order_id: string;
    provider_order_id: string;
  }>(
    `SELECT o.id AS order_id, p.provider_order_id
       FROM orders o
       JOIN payments p ON p.order_id = o.id
      WHERE o.status = 'pending_payment'
        AND o.placed_at <= ?
        AND p.provider_order_id IS NOT NULL`,
    cutoffIso,
  );

  const invService = new InventoryService(ctx.sqlite);
  let resolved = 0;

  for (const row of stuck) {
    const gwPayments = await ctx.paymentProvider.fetchPaymentsForOrder(
      row.provider_order_id,
    );
    const captured = gwPayments.find((p) => p.status === "captured");
    if (captured) {
      await ctx.sqlite.transaction((tx) =>
        confirmPrepaidOrderInTx(tx, invService, {
          orderId: row.order_id,
          provider: ctx.paymentProvider.name,
          providerOrderId: row.provider_order_id,
          providerPaymentId: captured.providerPaymentId,
          method: captured.method,
          feePaise: captured.feePaise,
          rawPayload: captured.raw,
        }),
      );
      resolved++;
    }
  }
  return resolved;
}

export async function generateRecurringExpenses(
  sqlite: SqlExecutor,
): Promise<number> {
  const today = getTodayIst();
  const templates = await sqlite.all<{
    id: string;
    category_id: string;
    amount_paise: number;
    gst_paise: number;
    expense_date: string;
    vendor: string | null;
    notes: string | null;
    recurrence: "monthly" | "quarterly" | "yearly";
    created_by: string | null;
  }>(
    `SELECT * FROM expenses WHERE recurrence IS NOT NULL AND parent_expense_id IS NULL`,
  );

  let created = 0;
  for (const tpl of templates) {
    const monthsStep =
      tpl.recurrence === "monthly"
        ? 1
        : tpl.recurrence === "quarterly"
          ? 3
          : 12;
    const latestChild = await sqlite.get<{ max_date: string | null }>(
      `SELECT MAX(expense_date) AS max_date FROM expenses WHERE parent_expense_id = ?`,
      tpl.id,
    );
    const anchor = latestChild?.max_date ?? tpl.expense_date;

    const nextDate = new Date(`${anchor}T00:00:00.000Z`);
    nextDate.setUTCMonth(nextDate.getUTCMonth() + monthsStep);
    const nextStr = nextDate.toISOString().slice(0, 10);

    if (nextStr <= today) {
      await sqlite.run(
        `INSERT INTO expenses (id, category_id, amount_paise, gst_paise, expense_date, vendor, notes, parent_expense_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(),
        tpl.category_id,
        tpl.amount_paise,
        tpl.gst_paise,
        nextStr,
        tpl.vendor,
        tpl.notes,
        tpl.id,
        tpl.created_by,
      );
      created++;
    }
  }
  return created;
}

export function startBackgroundScheduler(ctx: JobContext): () => void {
  const invService = new InventoryService(ctx.sqlite);
  const scheduled: cron.ScheduledTask[] = [];

  const register = (
    expr: string,
    name: string,
    ttlSec: number,
    fn: () => Promise<void> | void,
  ) => {
    const task = cron.schedule(expr, async () => {
      try {
        await runWithJobLock(ctx.sqlite, name, ttlSec, fn);
      } catch (err) {
        ctx.logger.error({ err, job: name }, "Background job failed");
      }
    });
    scheduled.push(task);
  };

  register("*/10 * * * * *", "outbox.process", 30, async () => {
    await processOutboxBatch(ctx.sqlite, ctx.mailer);
  });

  register("* * * * *", "reservations.expire", 45, async () => {
    await invService.expireStaleReservations();
  });

  register("*/5 * * * *", "payments.reconcile", 120, async () => {
    await reconcilePendingPayments(ctx);
  });

  register("5 * * * *", "metrics.daily", 120, async () => {
    const today = getTodayIst();
    await rebuildDailyMetricsForDays(ctx.sqlite, [
      addIstDays(today, -1),
      today,
    ]);
  });

  register("30 3 * * *", "stock.lowAlert", 300, async () => {
    const low = await ctx.sqlite.get<{ c: number }>(
      `SELECT COUNT(*) AS c FROM product_variants v JOIN inventory_levels il ON il.variant_id = v.id WHERE v.is_active = 1 AND (il.on_hand - il.reserved) <= v.low_stock_threshold`,
    );
    const lowCount = low?.c ?? 0;
    if (lowCount > 0) {
      await createAdminNotification(ctx.sqlite, {
        kind: "low_stock",
        title: `${lowCount} variant(s) at or below low-stock threshold`,
        link: "/admin/inventory?lowStockOnly=true",
      });
    }
  });

  register("30 20 * * *", "db.backup", 600, async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    await backupSqliteDatabase(
      ctx.sqlite,
      path.join(ctx.env.BACKUP_DIR, `daily-${stamp}.db`),
      Boolean(ctx.env.TURSO_DATABASE_URL),
    );
  });

  register("0 1 * * *", "sessions.cleanup", 300, async () => {
    const nowIso = new Date().toISOString();
    await ctx.sqlite.run(
      `DELETE FROM sessions WHERE expires_at < ? OR absolute_expires_at < ?`,
      nowIso,
      nowIso,
    );
    await generateRecurringExpenses(ctx.sqlite);
  });

  return () => {
    for (const t of scheduled) t.stop();
  };
}
