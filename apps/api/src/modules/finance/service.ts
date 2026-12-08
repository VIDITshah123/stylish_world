import {
  computeTaxInclusiveGst,
  getIstDateString,
  istDayToUtcRange,
  roundHalfUpDiv,
} from "@stylish-world/shared";
import type { SqlExecutor } from "../../db/connection.js";
import { getSettingValue } from "../settings/routes.js";

export interface PnlStatement {
  fromDate: string;
  toDate: string;
  grossSalesExGstPaise: number;
  discountsExGstPaise: number;
  shippingIncomeExGstPaise: number;
  refundsExGstPaise: number;
  netRevenuePaise: number;
  cogsSoldPaise: number;
  cogsRestockedPaise: number;
  cogsPaise: number;
  grossProfitPaise: number;
  fulfilmentCostsPaise: number;
  gatewayFeesPaise: number;
  writeoffsPaise: number;
  operatingExpensesPaise: number;
  netProfitPaise: number;
  grossMarginPct: number;
  netMarginPct: number;
  gstCollectedLiabilityPaise: number;
  completeness: {
    totalOrderLines: number;
    linesWithCost: number;
    costCoveragePct: number;
    ordersMissingCourierCost: number;
    ordersMissingGatewayFee: number;
    productsMissingCostCount: number;
    usingEstimatedFulfilmentCount: number;
    usingEstimatedGatewayCount: number;
  };
}

export async function computePnlStatement(
  sqlite: SqlExecutor,
  fromIstDate: string,
  toIstDate: string,
): Promise<PnlStatement> {
  const fromUtc = istDayToUtcRange(fromIstDate).fromUtc;
  const toUtc = istDayToUtcRange(toIstDate).toUtc;

  const checkoutCfg = await getSettingValue<{
    estimatedGatewayFeeBp?: number;
    estimatedCourierCostPaise?: number;
    estimatedPackagingCostPaise?: number;
  }>(sqlite, "checkout", {});

  const estGatewayBp = checkoutCfg.estimatedGatewayFeeBp ?? 200;
  const estCourierPaise = checkoutCfg.estimatedCourierCostPaise ?? 8500;
  const estPackagingPaise = checkoutCfg.estimatedPackagingCostPaise ?? 2500;

  const lineRows = await sqlite.all<{
    qty: number;
    unit_price_paise: number;
    discount_paise: number;
    line_total_paise: number;
    tax_rate_bp: number;
    tax_paise: number;
    unit_cost_paise: number | null;
  }>(
    `SELECT oi.qty, oi.unit_price_paise, oi.discount_paise, oi.line_total_paise,
            oi.tax_rate_bp, oi.tax_paise, oi.unit_cost_paise
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
      WHERE o.confirmed_at >= ? AND o.confirmed_at < ?
        AND o.status NOT IN ('pending_payment','awaiting_verification','cancelled')`,
    fromUtc,
    toUtc,
  );

  let grossSalesExGstPaise = 0;
  let discountsExGstPaise = 0;
  let cogsSoldPaise = 0;
  let linesWithCost = 0;
  let itemsTaxPaise = 0;

  for (const l of lineRows) {
    const grossInc = l.unit_price_paise * l.qty;
    const grossTax = computeTaxInclusiveGst(grossInc, l.tax_rate_bp);
    const grossEx = grossInc - grossTax;
    const lineNetEx = l.line_total_paise - l.tax_paise;
    grossSalesExGstPaise += grossEx;
    discountsExGstPaise += grossEx - lineNetEx;
    itemsTaxPaise += l.tax_paise;
    if (l.unit_cost_paise !== null) {
      cogsSoldPaise += l.unit_cost_paise * l.qty;
      linesWithCost++;
    }
  }

  const orderRows = await sqlite.all<{
    id: string;
    total_paise: number;
    payment_method: string;
    shipping_paise: number;
    shipping_tax_paise: number;
    cod_fee_paise: number;
    cod_fee_tax_paise: number;
    gateway_fee_paise: number | null;
    courier_cost_paise: number | null;
    packaging_cost_paise: number | null;
  }>(
    `SELECT id, total_paise, payment_method, shipping_paise, shipping_tax_paise,
            cod_fee_paise, cod_fee_tax_paise, gateway_fee_paise, courier_cost_paise, packaging_cost_paise
       FROM orders
      WHERE confirmed_at >= ? AND confirmed_at < ?
        AND status NOT IN ('pending_payment','awaiting_verification','cancelled')`,
    fromUtc,
    toUtc,
  );

  let shippingIncomeExGstPaise = 0;
  let shippingAndCodTaxPaise = 0;
  let fulfilmentCostsPaise = 0;
  let gatewayFeesPaise = 0;
  let ordersMissingCourierCost = 0;
  let ordersMissingGatewayFee = 0;
  let usingEstimatedFulfilmentCount = 0;
  let usingEstimatedGatewayCount = 0;

  for (const o of orderRows) {
    shippingIncomeExGstPaise +=
      o.shipping_paise -
      o.shipping_tax_paise +
      (o.cod_fee_paise - o.cod_fee_tax_paise);
    shippingAndCodTaxPaise += o.shipping_tax_paise + o.cod_fee_tax_paise;

    if (o.courier_cost_paise !== null) {
      fulfilmentCostsPaise += o.courier_cost_paise;
    } else {
      fulfilmentCostsPaise += estCourierPaise;
      ordersMissingCourierCost++;
      usingEstimatedFulfilmentCount++;
    }
    fulfilmentCostsPaise += o.packaging_cost_paise ?? estPackagingPaise;

    if (o.payment_method === "online") {
      if (o.gateway_fee_paise !== null) {
        gatewayFeesPaise += o.gateway_fee_paise;
      } else {
        gatewayFeesPaise += roundHalfUpDiv(o.total_paise * estGatewayBp, 10000);
        ordersMissingGatewayFee++;
        usingEstimatedGatewayCount++;
      }
    }
  }

  const refundRow = await sqlite.get<{ ex_gst: number; tax_paise: number }>(
    `SELECT COALESCE(SUM(amount_paise - tax_paise), 0) AS ex_gst,
            COALESCE(SUM(tax_paise), 0) AS tax_paise
       FROM refunds
      WHERE status = 'processed' AND processed_at >= ? AND processed_at < ?`,
    fromUtc,
    toUtc,
  );
  const refundsExGstPaise = refundRow?.ex_gst ?? 0;

  const restockRow = await sqlite.get<{ restocked_cogs: number }>(
    `SELECT COALESCE(SUM(qty_delta * COALESCE(unit_cost_paise, 0)), 0) AS restocked_cogs
       FROM inventory_movements
      WHERE type IN ('return_restock', 'correction')
        AND ref_type IN ('return', 'order_cancel')
        AND qty_delta > 0
        AND created_at >= ? AND created_at < ?`,
    fromUtc,
    toUtc,
  );
  const cogsRestockedPaise = restockRow?.restocked_cogs ?? 0;
  const cogsPaise = cogsSoldPaise - cogsRestockedPaise;

  const writeoffRow = await sqlite.get<{ writeoffs: number }>(
    `SELECT COALESCE(SUM(ABS(qty_delta) * COALESCE(unit_cost_paise, 0)), 0) AS writeoffs
       FROM inventory_movements
      WHERE type = 'write_off' AND created_at >= ? AND created_at < ?`,
    fromUtc,
    toUtc,
  );
  const writeoffsPaise = writeoffRow?.writeoffs ?? 0;

  const expRows = await sqlite.all<{ kind: string; net_amount: number }>(
    `SELECT ec.kind, COALESCE(SUM(e.amount_paise - e.gst_paise), 0) AS net_amount
       FROM expenses e
       JOIN expense_categories ec ON ec.id = e.category_id
      WHERE e.expense_date >= ? AND e.expense_date < ?
      GROUP BY ec.kind`,
    fromIstDate,
    toIstDate,
  );

  let operatingExpensesPaise = 0;
  for (const e of expRows) {
    if (e.kind === "fulfilment") {
      fulfilmentCostsPaise += e.net_amount;
    } else {
      operatingExpensesPaise += e.net_amount;
    }
  }

  const netRevenuePaise =
    grossSalesExGstPaise -
    discountsExGstPaise +
    shippingIncomeExGstPaise -
    refundsExGstPaise;
  const grossProfitPaise = netRevenuePaise - cogsPaise;
  const netProfitPaise =
    grossProfitPaise -
    fulfilmentCostsPaise -
    gatewayFeesPaise -
    writeoffsPaise -
    operatingExpensesPaise;

  const grossMarginPct =
    netRevenuePaise > 0
      ? Math.round((grossProfitPaise / netRevenuePaise) * 1000) / 10
      : 0;
  const netMarginPct =
    netRevenuePaise > 0
      ? Math.round((netProfitPaise / netRevenuePaise) * 1000) / 10
      : 0;

  const missingCostProducts = await sqlite.get<{ c: number }>(
    `SELECT COUNT(DISTINCT product_id) AS c FROM product_variants WHERE cost_paise IS NULL AND is_active = 1`,
  );

  const costCoveragePct =
    lineRows.length > 0
      ? Math.round((linesWithCost / lineRows.length) * 100)
      : 100;

  return {
    fromDate: fromIstDate,
    toDate: toIstDate,
    grossSalesExGstPaise,
    discountsExGstPaise,
    shippingIncomeExGstPaise,
    refundsExGstPaise,
    netRevenuePaise,
    cogsSoldPaise,
    cogsRestockedPaise,
    cogsPaise,
    grossProfitPaise,
    fulfilmentCostsPaise,
    gatewayFeesPaise,
    writeoffsPaise,
    operatingExpensesPaise,
    netProfitPaise,
    grossMarginPct,
    netMarginPct,
    gstCollectedLiabilityPaise:
      itemsTaxPaise + shippingAndCodTaxPaise - (refundRow?.tax_paise ?? 0),
    completeness: {
      totalOrderLines: lineRows.length,
      linesWithCost,
      costCoveragePct,
      ordersMissingCourierCost,
      ordersMissingGatewayFee,
      productsMissingCostCount: missingCostProducts?.c ?? 0,
      usingEstimatedFulfilmentCount,
      usingEstimatedGatewayCount,
    },
  };
}

export async function rebuildDailyMetricsForDays(
  sqlite: SqlExecutor,
  istDays: string[],
): Promise<void> {
  for (const day of istDays) {
    const nextDayDate = new Date(`${day}T00:00:00.000Z`);
    nextDayDate.setUTCDate(nextDayDate.getUTCDate() + 1);
    const nextDay = nextDayDate.toISOString().slice(0, 10);

    const pnl = await computePnlStatement(sqlite, day, nextDay);
    const { fromUtc, toUtc } = istDayToUtcRange(day);
    const counts = await sqlite.get<{ orders: number; units: number }>(
      `SELECT COUNT(DISTINCT o.id) AS orders, COALESCE(SUM(oi.qty), 0) AS units
         FROM orders o
         LEFT JOIN order_items oi ON oi.order_id = o.id
        WHERE o.confirmed_at >= ? AND o.confirmed_at < ?
          AND o.status NOT IN ('pending_payment','awaiting_verification','cancelled')`,
      fromUtc,
      toUtc,
    );

    await sqlite.run(
      `INSERT INTO daily_metrics (day, orders, units, net_revenue_paise, cogs_paise, fulfilment_paise, gateway_fees_paise, writeoffs_paise, expenses_paise, computed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ON CONFLICT(day) DO UPDATE SET
         orders = excluded.orders,
         units = excluded.units,
         net_revenue_paise = excluded.net_revenue_paise,
         cogs_paise = excluded.cogs_paise,
         fulfilment_paise = excluded.fulfilment_paise,
         gateway_fees_paise = excluded.gateway_fees_paise,
         writeoffs_paise = excluded.writeoffs_paise,
         expenses_paise = excluded.expenses_paise,
         computed_at = excluded.computed_at`,
      day,
      counts?.orders ?? 0,
      counts?.units ?? 0,
      pnl.netRevenuePaise,
      pnl.cogsPaise,
      pnl.fulfilmentCostsPaise,
      pnl.gatewayFeesPaise,
      pnl.writeoffsPaise,
      pnl.operatingExpensesPaise,
    );
  }
}

export function addIstDays(istDateStr: string, deltaDays: number): string {
  const d = new Date(`${istDateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function getTodayIst(): string {
  return getIstDateString(new Date());
}
