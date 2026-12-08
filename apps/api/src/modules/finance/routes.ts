import type { FastifyInstance } from "fastify";
import { stringify as stringifyCsv } from "csv-stringify/sync";
import { z } from "zod";
import { expenseCreateSchema, istDayToUtcRange } from "@stylish-world/shared";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import { requirePermission, requireStepUpAuth } from "../auth/middleware.js";
import {
  addIstDays,
  computePnlStatement,
  getTodayIst,
  rebuildDailyMetricsForDays,
} from "./service.js";

export async function registerFinanceRoutes(
  app: FastifyInstance,
): Promise<void> {
  const db = app.ctx.sqlite;

  app.get(
    "/api/v1/admin/expense-categories",
    { preHandler: requirePermission("finance:read") },
    async () => {
      return {
        items: await db.all(
          `SELECT * FROM expense_categories WHERE is_active = 1 ORDER BY name ASC`,
        ),
      };
    },
  );

  app.get(
    "/api/v1/admin/expenses",
    { preHandler: requirePermission("finance:read") },
    async (req) => {
      const q = z
        .object({
          from: z.string().optional(),
          to: z.string().optional(),
        })
        .parse(req.query);

      const items = await db.all(
        `SELECT e.*, ec.name AS category_name, ec.kind AS category_kind
           FROM expenses e
           JOIN expense_categories ec ON ec.id = e.category_id
          WHERE (? IS NULL OR e.expense_date >= ?)
            AND (? IS NULL OR e.expense_date < ?)
          ORDER BY e.expense_date DESC, e.created_at DESC`,
        q.from ?? null,
        q.from ?? null,
        q.to ?? null,
        q.to ?? null,
      );

      return { items };
    },
  );

  app.post(
    "/api/v1/admin/expenses",
    { preHandler: requirePermission("expenses:write") },
    async (req, reply) => {
      const input = expenseCreateSchema.parse(req.body);
      const id = newId();
      await db.run(
        `INSERT INTO expenses (id, category_id, amount_paise, gst_paise, expense_date, vendor, notes, attachment_url, recurrence, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        input.categoryId,
        input.amountPaise,
        input.gstPaise,
        input.expenseDate,
        input.vendor ?? null,
        input.notes ?? null,
        input.attachmentUrl ?? null,
        input.recurrence ?? null,
        req.auth!.userId,
      );

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "expense.created",
        entityType: "expense",
        entityId: id,
        after: input,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });

      return reply.code(201).send({ id });
    },
  );

  app.patch(
    "/api/v1/admin/expenses/:id",
    { preHandler: requirePermission("expenses:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const input = expenseCreateSchema.partial().parse(req.body);
      const existing = await db.get(`SELECT * FROM expenses WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Expense not found");

      await db.run(
        `UPDATE expenses
            SET category_id = COALESCE(?, category_id),
                amount_paise = COALESCE(?, amount_paise),
                gst_paise = COALESCE(?, gst_paise),
                expense_date = COALESCE(?, expense_date),
                vendor = CASE WHEN ? = 1 THEN ? ELSE vendor END,
                notes = CASE WHEN ? = 1 THEN ? ELSE notes END,
                attachment_url = CASE WHEN ? = 1 THEN ? ELSE attachment_url END,
                recurrence = CASE WHEN ? = 1 THEN ? ELSE recurrence END
          WHERE id = ?`,
        input.categoryId ?? null,
        input.amountPaise ?? null,
        input.gstPaise ?? null,
        input.expenseDate ?? null,
        input.vendor !== undefined ? 1 : 0,
        input.vendor ?? null,
        input.notes !== undefined ? 1 : 0,
        input.notes ?? null,
        input.attachmentUrl !== undefined ? 1 : 0,
        input.attachmentUrl ?? null,
        input.recurrence !== undefined ? 1 : 0,
        input.recurrence ?? null,
        id,
      );

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "expense.updated",
        entityType: "expense",
        entityId: id,
        before: existing,
        after: input,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { updated: true };
    },
  );

  app.delete(
    "/api/v1/admin/expenses/:id",
    { preHandler: requirePermission("expenses:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get(`SELECT * FROM expenses WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Expense not found");
      await db.run(`DELETE FROM expenses WHERE id = ?`, id);
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "expense.deleted",
        entityType: "expense",
        entityId: id,
        before: existing,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { deleted: true };
    },
  );

  app.get(
    "/api/v1/admin/finance/pnl",
    { preHandler: requirePermission("finance:read") },
    async (req) => {
      const today = getTodayIst();
      const monthStart = `${today.slice(0, 7)}-01`;
      const tomorrow = addIstDays(today, 1);

      const q = z
        .object({
          from: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .default(monthStart),
          to: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .default(tomorrow),
          compare: z.enum(["prev", "none"]).default("prev"),
        })
        .parse(req.query);

      const current = await computePnlStatement(db, q.from, q.to);

      let previous = null;
      if (q.compare === "prev") {
        const spanDays = Math.max(
          1,
          Math.round(
            (new Date(`${q.to}T00:00:00Z`).getTime() -
              new Date(`${q.from}T00:00:00Z`).getTime()) /
              86400000,
          ),
        );
        const prevFrom = addIstDays(q.from, -spanDays);
        previous = await computePnlStatement(db, prevFrom, q.from);
      }

      const fromUtc = istDayToUtcRange(q.from).fromUtc;
      const toUtc = istDayToUtcRange(q.to).toUtc;
      const drilldownOrders = await db.all(
        `SELECT o.id, o.order_no, o.confirmed_at, o.total_paise, o.tax_paise,
                o.gateway_fee_paise, o.courier_cost_paise,
                COALESCE((SELECT SUM(oi.unit_cost_paise * oi.qty) FROM order_items oi WHERE oi.order_id = o.id), 0) AS cogs_paise
           FROM orders o
          WHERE o.confirmed_at >= ? AND o.confirmed_at < ?
            AND o.status NOT IN ('pending_payment','awaiting_verification','cancelled')
          ORDER BY o.confirmed_at DESC`,
        fromUtc,
        toUtc,
      );

      return { current, previous, drilldownOrders };
    },
  );

  app.get(
    "/api/v1/admin/finance/export",
    { preHandler: [requirePermission("finance:read"), requireStepUpAuth()] },
    async (req, reply) => {
      const today = getTodayIst();
      const q = z
        .object({
          from: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .default(`${today.slice(0, 7)}-01`),
          to: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .default(addIstDays(today, 1)),
        })
        .parse(req.query);

      const pnl = await computePnlStatement(db, q.from, q.to);
      const rows = [
        {
          line: "Gross sales (ex-GST)",
          amount_paise: pnl.grossSalesExGstPaise,
        },
        { line: "Discounts (ex-GST)", amount_paise: -pnl.discountsExGstPaise },
        {
          line: "Shipping & COD income (ex-GST)",
          amount_paise: pnl.shippingIncomeExGstPaise,
        },
        {
          line: "Refunds & returns (ex-GST)",
          amount_paise: -pnl.refundsExGstPaise,
        },
        { line: "Net revenue", amount_paise: pnl.netRevenuePaise },
        { line: "Cost of goods sold", amount_paise: -pnl.cogsPaise },
        { line: "Gross profit", amount_paise: pnl.grossProfitPaise },
        { line: "Fulfilment costs", amount_paise: -pnl.fulfilmentCostsPaise },
        { line: "Payment gateway fees", amount_paise: -pnl.gatewayFeesPaise },
        { line: "Inventory write-offs", amount_paise: -pnl.writeoffsPaise },
        {
          line: "Operating expenses",
          amount_paise: -pnl.operatingExpensesPaise,
        },
        { line: "Net profit / (loss)", amount_paise: pnl.netProfitPaise },
      ];

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "finance.pnl_exported",
        entityType: "pnl",
        after: { from: q.from, to: q.to },
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });

      const csv = stringifyCsv(rows, { header: true });
      return reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header(
          "Content-Disposition",
          `attachment; filename="pnl-${q.from}-to-${q.to}.csv"`,
        )
        .send(csv);
    },
  );

  app.get(
    "/api/v1/admin/finance/profit-by",
    { preHandler: requirePermission("finance:read") },
    async (req) => {
      const today = getTodayIst();
      const q = z
        .object({
          dimension: z
            .enum(["product", "category", "brand", "channel", "coupon"])
            .default("product"),
          from: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .default(`${today.slice(0, 7)}-01`),
          to: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .default(addIstDays(today, 1)),
        })
        .parse(req.query);

      const fromUtc = istDayToUtcRange(q.from).fromUtc;
      const toUtc = istDayToUtcRange(q.to).toUtc;

      const groupByMap: Record<
        typeof q.dimension,
        { select: string; group: string }
      > = {
        product: {
          select: "p.id AS key, p.name AS label",
          group: "p.id, p.name",
        },
        category: {
          select: "c.id AS key, c.name AS label",
          group: "c.id, c.name",
        },
        brand: {
          select:
            "COALESCE(b.id, 'none') AS key, COALESCE(b.name, 'Unbranded') AS label",
          group: "b.id, b.name",
        },
        channel: {
          select: "o.channel AS key, o.channel AS label",
          group: "o.channel",
        },
        coupon: {
          select:
            "COALESCE(o.coupon_code, 'NONE') AS key, COALESCE(o.coupon_code, 'No coupon') AS label",
          group: "o.coupon_code",
        },
      };

      const g = groupByMap[q.dimension];
      const items = await db.all(
        `SELECT ${g.select},
                SUM(oi.qty) AS units,
                SUM(oi.line_total_paise - oi.tax_paise) AS net_revenue_paise,
                SUM(COALESCE(oi.unit_cost_paise, 0) * oi.qty) AS cogs_paise,
                SUM(oi.line_total_paise - oi.tax_paise - COALESCE(oi.unit_cost_paise, 0) * oi.qty) AS gross_profit_paise
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           JOIN product_variants pv ON pv.id = oi.variant_id
           JOIN products p ON p.id = pv.product_id
           JOIN categories c ON c.id = p.category_id
           LEFT JOIN brands b ON b.id = p.brand_id
          WHERE o.confirmed_at >= ? AND o.confirmed_at < ?
            AND o.status NOT IN ('pending_payment','awaiting_verification','cancelled')
          GROUP BY ${g.group}
          ORDER BY gross_profit_paise DESC`,
        fromUtc,
        toUtc,
      );

      return { dimension: q.dimension, items };
    },
  );

  app.get(
    "/api/v1/admin/finance/gst/summary",
    { preHandler: requirePermission("finance:read") },
    async (req) => {
      const today = getTodayIst();
      const q = z
        .object({
          from: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .default(`${today.slice(0, 7)}-01`),
          to: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .default(addIstDays(today, 1)),
        })
        .parse(req.query);

      const fromUtc = istDayToUtcRange(q.from).fromUtc;
      const toUtc = istDayToUtcRange(q.to).toUtc;

      const byHsn = await db.all(
        `SELECT COALESCE(oi.hsn_code, 'UNSET') AS hsn_code,
                oi.tax_rate_bp,
                SUM(oi.qty) AS total_qty,
                SUM(oi.line_total_paise - oi.tax_paise) AS taxable_value_paise,
                SUM(oi.tax_paise) AS total_tax_paise
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
          WHERE o.confirmed_at >= ? AND o.confirmed_at < ?
            AND o.status NOT IN ('pending_payment','awaiting_verification','cancelled')
          GROUP BY oi.hsn_code, oi.tax_rate_bp
          ORDER BY taxable_value_paise DESC`,
        fromUtc,
        toUtc,
      );

      const invoices = await db.all(
        `SELECT o.invoice_no, o.invoice_date, o.order_no, o.supply_state_code,
                o.total_paise, o.tax_paise, o.cgst_paise, o.sgst_paise, o.igst_paise
           FROM orders o
          WHERE o.confirmed_at >= ? AND o.confirmed_at < ?
            AND o.status NOT IN ('pending_payment','awaiting_verification','cancelled')
          ORDER BY o.invoice_no ASC`,
        fromUtc,
        toUtc,
      );

      return { byHsn, invoices };
    },
  );

  app.get(
    "/api/v1/admin/finance/inventory-valuation",
    { preHandler: requirePermission("finance:read") },
    async () => {
      const items = await db.all<{
        total_value_paise: number;
        on_hand: number;
      }>(
        `SELECT v.id AS variant_id, v.sku, p.name AS product_name, c.name AS category_name,
                il.on_hand, il.reserved, il.avg_cost_paise,
                (il.on_hand * il.avg_cost_paise) AS total_value_paise
           FROM inventory_levels il
           JOIN product_variants v ON v.id = il.variant_id
           JOIN products p ON p.id = v.product_id
           JOIN categories c ON c.id = p.category_id
          WHERE il.on_hand > 0
          ORDER BY total_value_paise DESC`,
      );

      const totalValuationPaise = items.reduce(
        (s, i) => s + i.total_value_paise,
        0,
      );
      const totalUnits = items.reduce((s, i) => s + i.on_hand, 0);

      return { totalValuationPaise, totalUnits, items };
    },
  );

  app.post(
    "/api/v1/admin/finance/rebuild-metrics",
    { preHandler: requirePermission("finance:read") },
    async () => {
      const today = getTodayIst();
      const days: string[] = [];
      for (let i = 29; i >= 0; i--) {
        days.push(addIstDays(today, -i));
      }
      await rebuildDailyMetricsForDays(db, days);
      return { rebuiltDays: days.length };
    },
  );
}
