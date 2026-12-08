"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatInr } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { apiFetch } from "@/lib/api-client";

interface DashboardData {
  range: string;
  kpis: {
    netRevenuePaise: number;
    prevNetRevenuePaise: number;
    netProfitPaise: number | null;
    prevNetProfitPaise: number | null;
    netMarginPct: number | null;
    prevNetMarginPct: number | null;
    ordersCount: number;
    prevOrdersCount: number;
    aovPaise: number;
    prevAovPaise: number;
  };
  completeness: {
    productsMissingCostCount: number;
    ordersMissingCourierCost: number;
  };
  series: Array<{
    day: string;
    netRevenuePaise: number;
    netProfitPaise: number;
  }>;
  categoryMix: Array<{ name: string; net_revenue_paise: number }>;
  attention: {
    toConfirmCod: number;
    toPack: number;
    toShip: number;
    returnsToReview: number;
    lowStock: number;
    failedPayments: number;
  };
  recentOrders: Array<{
    id: string;
    order_no: string;
    status: string;
    payment_method: string;
    total_paise: number;
    customer_name: string | null;
  }>;
}

function deltaLabel(cur: number, prev: number): string {
  if (prev === 0) return cur > 0 ? "+100% vs prev" : "0% vs prev";
  const pct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
  return `${pct >= 0 ? `+${pct}` : `−${Math.abs(pct)}`}% vs prev`;
}

export default function AdminDashboardPage() {
  const [range, setRange] = React.useState<"today" | "7d" | "30d" | "month">(
    "30d",
  );
  const [showTable, setShowTable] = React.useState(false);

  const q = useQuery({
    queryKey: ["admin-dashboard", range],
    queryFn: () =>
      apiFetch<DashboardData>(`/api/v1/admin/dashboard?range=${range}`),
  });

  const data = q.data;
  const maxCatRev = Math.max(
    1,
    ...(data?.categoryMix.map((c) => c.net_revenue_paise) ?? [1]),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-text text-[22px] font-medium text-ink">
          Dashboard
        </h1>
        <div className="inline-flex border border-mist bg-paper">
          {(
            [
              ["today", "Today"],
              ["7d", "7 days"],
              ["30d", "30 days"],
              ["month", "This month"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setRange(val)}
              className={`min-h-[38px] px-3 text-[13px] ${
                range === val
                  ? "bg-ink font-medium text-paper"
                  : "text-graphite hover:bg-fog"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {data && data.completeness.productsMissingCostCount > 0 ? (
        <Banner
          tone="warning"
          action={
            <Link href="/admin/products" className="font-medium underline">
              Fix now
            </Link>
          }
        >
          {data.completeness.productsMissingCostCount} active product(s) have no
          cost price, so profit is understated.
        </Banner>
      ) : null}

      {/* 5-KPI hairline-divided row (UI_UX §7.3) */}
      {data ? (
        <div className="grid grid-cols-2 divide-y divide-mist border border-mist bg-paper md:grid-cols-5 md:divide-x md:divide-y-0">
          <div className="p-4">
            <p className="text-[12px] text-pewter">Net revenue</p>
            <p className="mt-1 text-[20px] font-medium tabular-nums text-ink">
              {formatInr(data.kpis.netRevenuePaise)}
            </p>
            <p className="mt-1 text-[12px] tabular-nums text-pewter">
              {deltaLabel(
                data.kpis.netRevenuePaise,
                data.kpis.prevNetRevenuePaise,
              )}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[12px] text-pewter">Net profit</p>
            <p
              className={`mt-1 text-[20px] font-medium tabular-nums ${
                (data.kpis.netProfitPaise ?? 0) < 0 ? "text-brick" : "text-ink"
              }`}
            >
              {data.kpis.netProfitPaise !== null
                ? formatInr(data.kpis.netProfitPaise)
                : "—"}
            </p>
            <p className="mt-1 text-[12px] tabular-nums text-pewter">
              {data.kpis.netProfitPaise !== null &&
              data.kpis.prevNetProfitPaise !== null
                ? deltaLabel(
                    data.kpis.netProfitPaise,
                    data.kpis.prevNetProfitPaise,
                  )
                : "Restricted"}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[12px] text-pewter">Net margin</p>
            <p className="mt-1 text-[20px] font-medium tabular-nums text-ink">
              {data.kpis.netMarginPct !== null
                ? `${data.kpis.netMarginPct}%`
                : "—"}
            </p>
            <p className="mt-1 text-[12px] tabular-nums text-pewter">
              {data.kpis.netMarginPct !== null &&
              data.kpis.prevNetMarginPct !== null
                ? `Prev ${data.kpis.prevNetMarginPct}%`
                : "—"}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[12px] text-pewter">Orders</p>
            <p className="mt-1 text-[20px] font-medium tabular-nums text-ink">
              {data.kpis.ordersCount}
            </p>
            <p className="mt-1 text-[12px] tabular-nums text-pewter">
              {deltaLabel(data.kpis.ordersCount, data.kpis.prevOrdersCount)}
            </p>
          </div>
          <div className="col-span-2 p-4 md:col-span-1">
            <p className="text-[12px] text-pewter">Avg order</p>
            <p className="mt-1 text-[20px] font-medium tabular-nums text-ink">
              {formatInr(data.kpis.aovPaise)}
            </p>
            <p className="mt-1 text-[12px] tabular-nums text-pewter">
              {deltaLabel(data.kpis.aovPaise, data.kpis.prevAovPaise)}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Revenue & Profit chart */}
        <div className="border border-mist bg-paper p-5 lg:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-medium text-ink">Revenue and profit</h2>
            <button
              type="button"
              onClick={() => setShowTable((v) => !v)}
              className="text-[12px] text-pewter underline"
            >
              {showTable ? "View chart" : "View as table"}
            </button>
          </div>

          {showTable ? (
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-[13px] tabular-nums">
                <thead>
                  <tr className="border-b border-mist text-pewter">
                    <th className="py-2">Day (IST)</th>
                    <th className="py-2 text-right">Net revenue</th>
                    <th className="py-2 text-right">Net profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mist">
                  {(data?.series ?? []).map((row) => (
                    <tr key={row.day}>
                      <td className="py-2">{row.day}</td>
                      <td className="py-2 text-right">
                        {formatInr(row.netRevenuePaise)}
                      </td>
                      <td className="py-2 text-right">
                        {formatInr(row.netProfitPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data?.series ?? []}>
                  <CartesianGrid stroke="#E4E3DF" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 11, fill: "#66645F" }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#66645F" }}
                    tickFormatter={(v) => `₹${Math.round(Number(v) / 100)}`}
                  />
                  <Tooltip
                    formatter={(val) => formatInr(Number(val))}
                    labelStyle={{ color: "#000000" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="netRevenuePaise"
                    name="Net revenue"
                    stroke="#000000"
                    strokeWidth={1.75}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="netProfitPaise"
                    name="Net profit"
                    stroke="#4B6053"
                    strokeWidth={1.75}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Needs your attention */}
        <div className="border border-mist bg-paper p-5 lg:col-span-4">
          <h2 className="mb-3 font-medium text-ink">Needs your attention</h2>
          {data ? (
            <ul className="divide-y divide-mist">
              {[
                {
                  label: "COD orders to verify",
                  count: data.attention.toConfirmCod,
                  href: "/admin/orders?status=awaiting_verification",
                },
                {
                  label: "Orders to pack",
                  count: data.attention.toPack,
                  href: "/admin/orders?status=confirmed",
                },
                {
                  label: "Orders to ship",
                  count: data.attention.toShip,
                  href: "/admin/orders?status=packed",
                },
                {
                  label: "Returns to review",
                  count: data.attention.returnsToReview,
                  href: "/admin/returns",
                },
                {
                  label: "Low-stock items",
                  count: data.attention.lowStock,
                  href: "/admin/inventory?lowStockOnly=true",
                },
                {
                  label: "Failed webhooks",
                  count: data.attention.failedPayments,
                  href: "/admin/system",
                },
              ].map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="flex min-h-[42px] items-center justify-between hover:bg-fog"
                  >
                    <span className="text-graphite">{item.label}</span>
                    <span className="font-medium tabular-nums text-ink">
                      {item.count}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Category mix */}
        <div className="border border-mist bg-paper p-5 lg:col-span-5">
          <h2 className="mb-4 font-medium text-ink">Sales by category</h2>
          <div className="space-y-3">
            {(data?.categoryMix ?? []).length === 0 ? (
              <p className="text-[13px] text-pewter">
                No confirmed sales in this period.
              </p>
            ) : (
              data?.categoryMix.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="flex justify-between text-[13px]">
                    <span className="text-ink">{cat.name}</span>
                    <span className="tabular-nums text-pewter">
                      {formatInr(cat.net_revenue_paise)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-fog">
                    <div
                      className="h-full bg-ink"
                      style={{
                        width: `${Math.max(4, Math.round((cat.net_revenue_paise / maxCatRev) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent orders */}
        <div className="border border-mist bg-paper p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-medium text-ink">Recent orders</h2>
            <Link
              href="/admin/orders"
              className="text-[13px] text-ink underline"
            >
              View all
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-mist text-pewter">
                  <th className="py-2">Order</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist">
                {(data?.recentOrders ?? []).map((o) => (
                  <tr key={o.id} className="hover:bg-fog">
                    <td className="py-2.5 font-medium">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="text-ink hover:underline"
                      >
                        {o.order_no}
                      </Link>
                    </td>
                    <td className="py-2.5">{o.customer_name ?? "Guest"}</td>
                    <td className="py-2.5">
                      <Badge>{o.status.replace(/_/g, " ")}</Badge>
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-ink">
                      {formatInr(o.total_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
