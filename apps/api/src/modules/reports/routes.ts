import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { hasPermission, istDayToUtcRange } from "@stylish-world/shared";
import { requireAnyPermission } from "../auth/middleware.js";
import {
  addIstDays,
  computePnlStatement,
  getTodayIst,
} from "../finance/service.js";

export async function registerReportRoutes(
  app: FastifyInstance,
): Promise<void> {
  const db = app.ctx.sqlite;

  app.get(
    "/api/v1/admin/dashboard",
    { preHandler: requireAnyPermission(["finance:read", "orders:read"]) },
    async (req) => {
      const q = z
        .object({
          range: z.enum(["today", "7d", "30d", "month"]).default("30d"),
        })
        .parse(req.query);

      const today = getTodayIst();
      const tomorrow = addIstDays(today, 1);
      const fromDate =
        q.range === "today"
          ? today
          : q.range === "7d"
            ? addIstDays(today, -6)
            : q.range === "month"
              ? `${today.slice(0, 7)}-01`
              : addIstDays(today, -29);

      const canReadFinance = hasPermission(req.auth!.role, "finance:read");
      const pnl = await computePnlStatement(db, fromDate, tomorrow);

      const spanDays = Math.max(
        1,
        Math.round(
          (new Date(`${tomorrow}T00:00:00Z`).getTime() -
            new Date(`${fromDate}T00:00:00Z`).getTime()) /
            86400000,
        ),
      );
      const prevFrom = addIstDays(fromDate, -spanDays);
      const prevPnl = await computePnlStatement(db, prevFrom, fromDate);

      const fromUtc = istDayToUtcRange(fromDate).fromUtc;
      const toUtc = istDayToUtcRange(tomorrow).toUtc;
      const prevFromUtc = istDayToUtcRange(prevFrom).fromUtc;

      const orderStats = (await db.get<{ count: number; gross_paise: number }>(
        `SELECT COUNT(*) AS count, COALESCE(SUM(total_paise), 0) AS gross_paise
           FROM orders
          WHERE confirmed_at >= ? AND confirmed_at < ?
            AND status NOT IN ('pending_payment','awaiting_verification','cancelled')`,
        fromUtc,
        toUtc,
      )) ?? { count: 0, gross_paise: 0 };

      const prevOrderStats = (await db.get<{
        count: number;
        gross_paise: number;
      }>(
        `SELECT COUNT(*) AS count, COALESCE(SUM(total_paise), 0) AS gross_paise
           FROM orders
          WHERE confirmed_at >= ? AND confirmed_at < ?
            AND status NOT IN ('pending_payment','awaiting_verification','cancelled')`,
        prevFromUtc,
        fromUtc,
      )) ?? { count: 0, gross_paise: 0 };

      const aovPaise =
        orderStats.count > 0
          ? Math.round(pnl.netRevenuePaise / orderStats.count)
          : 0;
      const prevAovPaise =
        prevOrderStats.count > 0
          ? Math.round(prevPnl.netRevenuePaise / prevOrderStats.count)
          : 0;

      const series: Array<{
        day: string;
        netRevenuePaise: number;
        netProfitPaise: number;
      }> = [];
      for (let i = 0; i < Math.min(spanDays, 31); i++) {
        const d = addIstDays(fromDate, i);
        const dayPnl = await computePnlStatement(db, d, addIstDays(d, 1));
        series.push({
          day: d,
          netRevenuePaise: dayPnl.netRevenuePaise,
          netProfitPaise: canReadFinance ? dayPnl.netProfitPaise : 0,
        });
      }

      const categoryMix = await db.all<{
        name: string;
        net_revenue_paise: number;
      }>(
        `SELECT c.name, COALESCE(SUM(oi.line_total_paise - oi.tax_paise), 0) AS net_revenue_paise
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           JOIN product_variants pv ON pv.id = oi.variant_id
           JOIN products p ON p.id = pv.product_id
           JOIN categories c ON c.id = p.category_id
          WHERE o.confirmed_at >= ? AND o.confirmed_at < ?
            AND o.status NOT IN ('pending_payment','awaiting_verification','cancelled')
          GROUP BY c.id, c.name
          ORDER BY net_revenue_paise DESC`,
        fromUtc,
        toUtc,
      );

      const toConfirmCod =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM orders WHERE status = 'awaiting_verification'`,
          )
        )?.c ?? 0;
      const toPack =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM orders WHERE status = 'confirmed'`,
          )
        )?.c ?? 0;
      const toShip =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM orders WHERE status = 'packed'`,
          )
        )?.c ?? 0;
      const returnsToReview =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM returns WHERE status IN ('requested','received')`,
          )
        )?.c ?? 0;
      const lowStock =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c
               FROM product_variants v
               JOIN inventory_levels il ON il.variant_id = v.id
              WHERE v.is_active = 1 AND (il.on_hand - il.reserved) <= v.low_stock_threshold`,
          )
        )?.c ?? 0;
      const failedPayments =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM webhook_events WHERE status = 'failed'`,
          )
        )?.c ?? 0;

      const recentOrders = await db.all(
        `SELECT id, order_no, status, payment_method, total_paise, placed_at,
                json_extract(shipping_address, '$.fullName') AS customer_name
           FROM orders
          ORDER BY placed_at DESC
          LIMIT 6`,
      );

      return {
        range: q.range,
        fromDate,
        toDate: today,
        kpis: {
          netRevenuePaise: pnl.netRevenuePaise,
          prevNetRevenuePaise: prevPnl.netRevenuePaise,
          netProfitPaise: canReadFinance ? pnl.netProfitPaise : null,
          prevNetProfitPaise: canReadFinance ? prevPnl.netProfitPaise : null,
          netMarginPct: canReadFinance ? pnl.netMarginPct : null,
          prevNetMarginPct: canReadFinance ? prevPnl.netMarginPct : null,
          ordersCount: orderStats.count,
          prevOrdersCount: prevOrderStats.count,
          aovPaise,
          prevAovPaise,
        },
        completeness: pnl.completeness,
        series,
        categoryMix,
        attention: {
          toConfirmCod,
          toPack,
          toShip,
          returnsToReview,
          lowStock,
          failedPayments,
        },
        recentOrders,
      };
    },
  );
}
