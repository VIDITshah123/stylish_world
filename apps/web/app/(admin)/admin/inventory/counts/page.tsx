"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminStockCountsPage() {
  const { showToast } = useToast();
  const [countsMap, setCountsMap] = React.useState<Record<string, string>>({});

  const invQ = useQuery({
    queryKey: ["admin-inv-count"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          variant_id: string;
          sku: string;
          product_name: string;
          on_hand: number;
        }>;
      }>("/api/v1/admin/inventory"),
  });
  const countsQ = useQuery({
    queryKey: ["admin-stock-counts"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          status: string;
          notes: string | null;
          created_at: string;
        }>;
      }>("/api/v1/admin/inventory/stock-counts"),
  });

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = (invQ.data?.items ?? [])
      .filter(
        (i) =>
          countsMap[i.variant_id] !== undefined &&
          countsMap[i.variant_id] !== "",
      )
      .map((i) => ({
        variantId: i.variant_id,
        countedQty: Number(countsMap[i.variant_id]),
      }));
    if (items.length === 0) return;

    await apiFetch("/api/v1/admin/inventory/stock-counts", {
      method: "POST",
      json: { notes: "Cycle count", items },
    });
    showToast({ message: "Cycle count saved as draft" });
    await countsQ.refetch();
  };

  const handleApprove = async (id: string) => {
    await apiFetch(`/api/v1/admin/inventory/stock-counts/${id}/approve`, {
      method: "POST",
    });
    showToast({ message: "Stock count approved & ledger updated" });
    await countsQ.refetch();
    await invQ.refetch();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-[22px] font-medium text-ink">
        Cycle stock counts (P1)
      </h1>

      <form
        onSubmit={handleStart}
        className="space-y-4 border border-mist bg-paper p-5"
      >
        <p className="text-[13px] text-pewter">
          Enter physical quantities for variants you counted, then approve
          variances.
        </p>
        <div className="max-h-72 overflow-y-auto border border-mist">
          <table className="w-full text-left text-[13px] tabular-nums">
            <thead>
              <tr className="border-b border-mist text-pewter">
                <th className="px-3 py-2">SKU</th>
                <th className="px-3 py-2 text-right">System</th>
                <th className="px-3 py-2 text-right">Physical</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mist">
              {(invQ.data?.items ?? []).map((v) => (
                <tr key={v.variant_id}>
                  <td className="px-3 py-2">
                    {v.sku} — {v.product_name}
                  </td>
                  <td className="px-3 text-right">{v.on_hand}</td>
                  <td className="px-3 text-right">
                    <input
                      type="number"
                      min={0}
                      placeholder={String(v.on_hand)}
                      value={countsMap[v.variant_id] ?? ""}
                      onChange={(e) =>
                        setCountsMap((p) => ({
                          ...p,
                          [v.variant_id]: e.target.value,
                        }))
                      }
                      className="h-9 w-24 rounded-control border border-mist px-2 text-right"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button type="submit">Save count sheet</Button>
      </form>

      <div className="border border-mist bg-paper p-5">
        <h2 className="mb-3 font-medium text-ink">Recent counts</h2>
        <ul className="divide-y divide-mist">
          {(countsQ.data?.items ?? []).map((c) => (
            <li key={c.id} className="flex items-center justify-between py-3">
              <div>
                <p className="font-medium text-ink">{c.id}</p>
                <p className="text-[12px] text-pewter">
                  {c.created_at.slice(0, 10)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={c.status === "approved" ? "sage" : "ochre"}>
                  {c.status}
                </Badge>
                {c.status === "draft" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleApprove(c.id)}
                  >
                    Approve variances
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
