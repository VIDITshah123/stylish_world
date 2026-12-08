"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { formatInr } from "@stylish-world/shared";
import { apiFetch } from "@/lib/api-client";

export default function AdminProfitByPage() {
  const [dimension, setDimension] = React.useState<
    "product" | "category" | "brand" | "channel" | "coupon"
  >("product");

  const q = useQuery({
    queryKey: ["admin-profit-by", dimension],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          key: string;
          label: string;
          units: number;
          net_revenue_paise: number;
          cogs_paise: number;
          gross_profit_paise: number;
        }>;
      }>(`/api/v1/admin/finance/profit-by?dimension=${dimension}`),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[22px] font-medium text-ink">
          Profit by dimension (P1)
        </h1>
        <div className="inline-flex border border-mist bg-paper">
          {(["product", "category", "brand", "channel", "coupon"] as const).map(
            (d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDimension(d)}
                className={`min-h-[38px] px-3 text-[13px] capitalize ${
                  dimension === d
                    ? "bg-ink font-medium text-paper"
                    : "text-graphite hover:bg-fog"
                }`}
              >
                {d}
              </button>
            ),
          )}
        </div>
      </div>

      <div className="border border-mist bg-paper">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3 capitalize">{dimension}</th>
              <th className="px-4 py-3 text-right">Units</th>
              <th className="px-4 py-3 text-right">Net revenue</th>
              <th className="px-4 py-3 text-right">COGS</th>
              <th className="px-4 py-3 text-right">Gross profit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((row) => (
              <tr key={row.key} className="h-[44px]">
                <td className="px-4 font-medium text-ink">{row.label}</td>
                <td className="px-4 text-right">{row.units}</td>
                <td className="px-4 text-right">
                  {formatInr(row.net_revenue_paise)}
                </td>
                <td className="px-4 text-right text-pewter">
                  {formatInr(row.cogs_paise)}
                </td>
                <td
                  className={`px-4 text-right font-medium ${
                    row.gross_profit_paise < 0 ? "text-brick" : "text-sage-deep"
                  }`}
                >
                  {formatInr(row.gross_profit_paise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
