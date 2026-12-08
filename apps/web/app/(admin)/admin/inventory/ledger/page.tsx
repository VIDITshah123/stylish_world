"use client";

import { useQuery } from "@tanstack/react-query";
import { formatInr, formatIstDateTime } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-client";

export default function AdminInventoryLedgerPage() {
  const q = useQuery({
    queryKey: ["admin-ledger"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          sku: string;
          product_name: string;
          type: string;
          qty_delta: number;
          unit_cost_paise?: number | null;
          reason: string | null;
          actor_name: string | null;
          created_at: string;
        }>;
      }>("/api/v1/admin/inventory/ledger?limit=100"),
  });

  return (
    <div className="space-y-5">
      <h1 className="text-[22px] font-medium text-ink">
        Inventory ledger (append-only)
      </h1>
      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-[12px] text-pewter">
              <th className="px-4 py-3 font-medium">When (IST)</th>
              <th className="px-4 py-3 font-medium">SKU / Product</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 text-right font-medium">Delta</th>
              <th className="px-4 py-3 text-right font-medium">Unit cost</th>
              <th className="px-4 py-3 font-medium">Reason</th>
              <th className="px-4 py-3 font-medium">Actor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((m) => (
              <tr key={m.id} className="h-[44px]">
                <td className="px-4 text-pewter">
                  {formatIstDateTime(m.created_at)}
                </td>
                <td className="px-4">
                  <span className="font-medium text-ink">{m.sku}</span> ·{" "}
                  {m.product_name}
                </td>
                <td className="px-4">
                  <Badge>{m.type}</Badge>
                </td>
                <td
                  className={`px-4 text-right font-medium ${
                    m.qty_delta < 0 ? "text-brick" : "text-sage-deep"
                  }`}
                >
                  {m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta}
                </td>
                <td className="px-4 text-right text-pewter">
                  {m.unit_cost_paise !== null && m.unit_cost_paise !== undefined
                    ? formatInr(m.unit_cost_paise)
                    : "—"}
                </td>
                <td className="px-4 text-graphite">{m.reason ?? "—"}</td>
                <td className="px-4 text-pewter">{m.actor_name ?? "System"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
