"use client";

import { useQuery } from "@tanstack/react-query";
import { formatInr } from "@stylish-world/shared";
import { apiFetch } from "@/lib/api-client";

export default function AdminInventoryValuationPage() {
  const q = useQuery({
    queryKey: ["admin-valuation"],
    queryFn: () =>
      apiFetch<{
        totalValuationPaise: number;
        totalUnits: number;
        items: Array<{
          variant_id: string;
          sku: string;
          product_name: string;
          category_name: string;
          on_hand: number;
          avg_cost_paise: number;
          total_value_paise: number;
        }>;
      }>("/api/v1/admin/finance/inventory-valuation"),
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-medium text-ink">
          Inventory valuation (P1)
        </h1>
        <p className="text-[16px] font-medium tabular-nums text-ink">
          Total: {formatInr(q.data?.totalValuationPaise ?? 0)} (
          {q.data?.totalUnits ?? 0} units)
        </p>
      </div>
      <div className="border border-mist bg-paper">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3">SKU / Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">On hand</th>
              <th className="px-4 py-3 text-right">WAC</th>
              <th className="px-4 py-3 text-right">Valuation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((r) => (
              <tr key={r.variant_id} className="h-[44px]">
                <td className="px-4">
                  <span className="font-medium text-ink">{r.sku}</span> ·{" "}
                  {r.product_name}
                </td>
                <td className="px-4 text-pewter">{r.category_name}</td>
                <td className="px-4 text-right">{r.on_hand}</td>
                <td className="px-4 text-right">
                  {formatInr(r.avg_cost_paise)}
                </td>
                <td className="px-4 text-right font-medium text-ink">
                  {formatInr(r.total_value_paise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
