"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatInr, getIstDateString } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { apiFetch } from "@/lib/api-client";

interface PnlData {
  fromDate: string;
  toDate: string;
  grossSalesExGstPaise: number;
  discountsExGstPaise: number;
  shippingIncomeExGstPaise: number;
  refundsExGstPaise: number;
  netRevenuePaise: number;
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
    costCoveragePct: number;
    ordersMissingCourierCost: number;
    ordersMissingGatewayFee: number;
  };
}

export default function AdminPnlPage() {
  const today = getIstDateString();
  const [from, setFrom] = React.useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = React.useState(() => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [showTable, setShowTable] = React.useState(false);

  const q = useQuery({
    queryKey: ["admin-pnl", from, to],
    queryFn: () =>
      apiFetch<{
        current: PnlData;
        previous: PnlData | null;
        drilldownOrders: Array<{
          id: string;
          order_no: string;
          total_paise: number;
          tax_paise: number;
          cogs_paise: number;
        }>;
      }>(`/api/v1/admin/finance/pnl?from=${from}&to=${to}&compare=prev`),
  });

  const cur = q.data?.current;
  const prev = q.data?.previous;

  const statementRows = cur
    ? [
        {
          label: "Gross sales (ex-GST)",
          cur: cur.grossSalesExGstPaise,
          prev: prev?.grossSalesExGstPaise ?? 0,
          subtotal: false,
        },
        {
          label: "− Discounts",
          cur: -cur.discountsExGstPaise,
          prev: -(prev?.discountsExGstPaise ?? 0),
          subtotal: false,
        },
        {
          label: "+ Shipping & COD income",
          cur: cur.shippingIncomeExGstPaise,
          prev: prev?.shippingIncomeExGstPaise ?? 0,
          subtotal: false,
        },
        {
          label: "− Refunds & returns",
          cur: -cur.refundsExGstPaise,
          prev: -(prev?.refundsExGstPaise ?? 0),
          subtotal: false,
        },
        {
          label: "Net revenue",
          cur: cur.netRevenuePaise,
          prev: prev?.netRevenuePaise ?? 0,
          subtotal: true,
        },
        {
          label: "− Cost of goods sold",
          cur: -cur.cogsPaise,
          prev: -(prev?.cogsPaise ?? 0),
          subtotal: false,
        },
        {
          label: "Gross profit",
          cur: cur.grossProfitPaise,
          prev: prev?.grossProfitPaise ?? 0,
          subtotal: true,
        },
        {
          label: "− Fulfilment costs",
          cur: -cur.fulfilmentCostsPaise,
          prev: -(prev?.fulfilmentCostsPaise ?? 0),
          subtotal: false,
        },
        {
          label: "− Payment gateway fees",
          cur: -cur.gatewayFeesPaise,
          prev: -(prev?.gatewayFeesPaise ?? 0),
          subtotal: false,
        },
        {
          label: "− Inventory write-offs",
          cur: -cur.writeoffsPaise,
          prev: -(prev?.writeoffsPaise ?? 0),
          subtotal: false,
        },
        {
          label: "− Operating expenses",
          cur: -cur.operatingExpensesPaise,
          prev: -(prev?.operatingExpensesPaise ?? 0),
          subtotal: false,
        },
        {
          label: cur.netProfitPaise < 0 ? "Net loss" : "Net profit",
          cur: cur.netProfitPaise,
          prev: prev?.netProfitPaise ?? 0,
          subtotal: true,
          isFinal: true,
        },
      ]
    : [];

  const chartData = cur
    ? [
        { name: "Net rev", val: cur.netRevenuePaise, color: "#000000" },
        { name: "COGS", val: -cur.cogsPaise, color: "#9B4A43" },
        { name: "Gross", val: cur.grossProfitPaise, color: "#4B6053" },
        { name: "Fulfil", val: -cur.fulfilmentCostsPaise, color: "#9B4A43" },
        { name: "Gateway", val: -cur.gatewayFeesPaise, color: "#9B4A43" },
        { name: "OpEx", val: -cur.operatingExpensesPaise, color: "#9B4A43" },
        {
          name: "Net",
          val: cur.netProfitPaise,
          color: cur.netProfitPaise < 0 ? "#9B4A43" : "#000000",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[22px] font-medium text-ink">
          Profit &amp; loss (IST, ex-GST)
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-[40px] rounded-control border border-mist bg-paper px-3 text-[13px]"
          />
          <span className="text-pewter">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-[40px] rounded-control border border-mist bg-paper px-3 text-[13px]"
          />
          <a
            href={`/api/v1/admin/finance/export?from=${from}&to=${to}`}
            className="inline-flex min-h-[40px] items-center rounded-control border border-ink bg-paper px-4 text-[13px] font-medium text-ink hover:bg-fog"
          >
            Export CSV
          </a>
        </div>
      </div>

      {cur &&
      (cur.completeness.costCoveragePct < 100 ||
        cur.completeness.ordersMissingCourierCost > 0) ? (
        <Banner tone="warning">
          {cur.completeness.costCoveragePct}% of order lines have a cost price.{" "}
          {cur.completeness.ordersMissingCourierCost} order(s) use estimated
          courier costs.
        </Banner>
      ) : null}

      {cur ? (
        <div className="border border-mist bg-paper p-6">
          <table className="w-full text-left text-[14px] tabular-nums">
            <thead>
              <tr className="border-b border-mist text-[12px] text-pewter">
                <th className="py-2 font-medium">Line item</th>
                <th className="py-2 text-right font-medium">Selected period</th>
                <th className="py-2 text-right font-medium">Previous period</th>
              </tr>
            </thead>
            <tbody>
              {statementRows.map((row) => (
                <tr
                  key={row.label}
                  className={
                    row.subtotal
                      ? "border-t border-mist font-semibold text-ink"
                      : "border-t border-mist/40 text-graphite"
                  }
                >
                  <td className={`py-3 ${row.isFinal ? "text-[16px]" : ""}`}>
                    <span>{row.label}</span>
                    {row.isFinal && row.cur < 0 ? (
                      <Badge tone="brick" className="ml-2">
                        Loss
                      </Badge>
                    ) : null}
                  </td>
                  <td
                    className={`py-3 text-right ${row.isFinal ? "text-[16px]" : ""} ${
                      row.isFinal && row.cur < 0 ? "text-brick" : ""
                    }`}
                  >
                    {formatInr(row.cur)}
                  </td>
                  <td className="py-3 text-right text-pewter">
                    {formatInr(row.prev)}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-mist text-[13px] text-pewter">
                <td className="py-2.5">Gross margin / Net margin</td>
                <td className="py-2.5 text-right">
                  {cur.grossMarginPct}% / {cur.netMarginPct}%
                </td>
                <td className="py-2.5 text-right">
                  {prev
                    ? `${prev.grossMarginPct}% / ${prev.netMarginPct}%`
                    : "—"}
                </td>
              </tr>
              <tr className="text-[12px] text-pewter">
                <td className="py-1">GST liability (excluded from revenue)</td>
                <td className="py-1 text-right">
                  {formatInr(cur.gstCollectedLiabilityPaise)}
                </td>
                <td className="py-1 text-right">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="border border-mist bg-paper p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-medium text-ink">Profit bridge</h2>
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="text-[12px] text-pewter underline"
          >
            {showTable ? "View chart" : "View as table"}
          </button>
        </div>

        {showTable ? (
          <table className="w-full text-left text-[13px] tabular-nums">
            <tbody>
              {chartData.map((d) => (
                <tr key={d.name} className="border-t border-mist">
                  <td className="py-2">{d.name}</td>
                  <td className="py-2 text-right">{formatInr(d.val)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="#E4E3DF" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: "#66645F" }}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#66645F" }}
                  tickFormatter={(v) => `₹${Math.round(Number(v) / 100)}`}
                />
                <Tooltip formatter={(val) => formatInr(Number(val))} />
                <Bar dataKey="val">
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Drill-down orders */}
      <div className="border border-mist bg-paper p-5">
        <h2 className="mb-3 font-medium text-ink">
          Underlying orders ({q.data?.drilldownOrders.length ?? 0})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] tabular-nums">
            <thead>
              <tr className="border-b border-mist text-pewter">
                <th className="py-2">Order</th>
                <th className="py-2 text-right">Total (incl. GST)</th>
                <th className="py-2 text-right">GST</th>
                <th className="py-2 text-right">COGS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mist">
              {(q.data?.drilldownOrders ?? []).map((o) => (
                <tr key={o.id}>
                  <td className="py-2">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-medium text-ink hover:underline"
                    >
                      {o.order_no}
                    </Link>
                  </td>
                  <td className="py-2 text-right">
                    {formatInr(o.total_paise)}
                  </td>
                  <td className="py-2 text-right text-pewter">
                    {formatInr(o.tax_paise)}
                  </td>
                  <td className="py-2 text-right">{formatInr(o.cogs_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
