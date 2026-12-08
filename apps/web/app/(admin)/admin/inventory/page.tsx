"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { formatInr } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

interface InvRow {
  variant_id: string;
  sku: string;
  product_name: string;
  on_hand: number;
  reserved: number;
  available: number;
  low_stock_threshold: number;
  avg_cost_paise?: number;
}

export default function AdminInventoryPage() {
  const { showToast } = useToast();
  const [lowOnly, setLowOnly] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [adjustTarget, setAdjustTarget] = React.useState<InvRow | null>(null);
  const [qtyDelta, setQtyDelta] = React.useState("-1");
  const [adjType, setAdjType] = React.useState<
    "adjustment" | "write_off" | "correction"
  >("adjustment");
  const [reason, setReason] = React.useState("Physical recount");
  const [thresholdTarget, setThresholdTarget] = React.useState<InvRow | null>(
    null,
  );
  const [thresholdVal, setThresholdVal] = React.useState("3");

  const q = useQuery({
    queryKey: ["admin-inventory", lowOnly, search],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (lowOnly) sp.set("lowStockOnly", "true");
      if (search) sp.set("search", search);
      return apiFetch<{ items: InvRow[] }>(
        `/api/v1/admin/inventory?${sp.toString()}`,
      );
    },
  });

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    try {
      await apiFetch("/api/v1/admin/inventory/adjust", {
        method: "POST",
        json: {
          variantId: adjustTarget.variant_id,
          qtyDelta: Number(qtyDelta),
          type: adjType,
          reason,
        },
      });
      showToast({ message: "Stock updated" });
      setAdjustTarget(null);
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to adjust stock",
        isError: true,
      });
    }
  };

  const handleUpdateThreshold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thresholdTarget) return;
    try {
      await apiFetch(
        `/api/v1/admin/inventory/thresholds/${thresholdTarget.variant_id}`,
        {
          method: "PATCH",
          json: { lowStockThreshold: Number(thresholdVal) },
        },
      );
      showToast({ message: "Low-stock threshold updated" });
      setThresholdTarget(null);
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to update threshold",
        isError: true,
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[22px] font-medium text-ink">Inventory</h1>
        <div className="flex gap-2">
          <Link href="/admin/inventory/ledger">
            <Button variant="secondary">View ledger</Button>
          </Link>
          <Link href="/admin/inventory/stock-in">
            <Button>Stock-in</Button>
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 border border-mist bg-paper p-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search SKU or product..."
          className="h-[40px] rounded-control border border-mist px-3 text-[13px] focus:border-ink focus:outline-none"
        />
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-graphite">
          <input
            type="checkbox"
            checked={lowOnly}
            onChange={(e) => setLowOnly(e.target.checked)}
            className="h-4 w-4 accent-ink"
          />
          <span>Low stock only</span>
        </label>
      </div>

      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-[12px] text-pewter">
              <th className="px-4 py-3 font-medium">SKU / Product</th>
              <th className="px-4 py-3 text-right font-medium">On hand</th>
              <th className="px-4 py-3 text-right font-medium">Reserved</th>
              <th className="px-4 py-3 text-right font-medium">Available</th>
              <th className="px-4 py-3 text-right font-medium">Avg cost</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((row) => {
              const isLow = row.available <= row.low_stock_threshold;
              const handleUpdateThreshold = async (e: React.FormEvent) => {
                e.preventDefault();
                if (!thresholdTarget) return;
                try {
                  await apiFetch(
                    `/api/v1/admin/inventory/thresholds/${thresholdTarget.variant_id}`,
                    {
                      method: "PATCH",
                      json: { lowStockThreshold: Number(thresholdVal) },
                    },
                  );
                  showToast({ message: "Low-stock threshold updated" });
                  setThresholdTarget(null);
                  await q.refetch();
                } catch (err) {
                  showToast({
                    message:
                      err instanceof Error
                        ? err.message
                        : "Unable to update threshold",
                    isError: true,
                  });
                }
              };

              return (
                <tr key={row.variant_id} className="h-[46px] hover:bg-fog">
                  <td className="px-4 py-2">
                    <p className="font-medium text-ink">{row.product_name}</p>
                    <p className="text-[12px] text-pewter">{row.sku}</p>
                  </td>
                  <td className="px-4 text-right">{row.on_hand}</td>
                  <td className="px-4 text-right text-pewter">
                    {row.reserved}
                  </td>
                  <td className="px-4 text-right font-medium">
                    {isLow ? (
                      <Badge tone={row.available === 0 ? "brick" : "ochre"}>
                        {row.available}
                      </Badge>
                    ) : (
                      row.available
                    )}
                  </td>
                  <td className="px-4 text-right text-pewter">
                    {row.avg_cost_paise !== undefined
                      ? formatInr(row.avg_cost_paise)
                      : "—"}
                  </td>
                  <td className="px-4 text-right">
                    <div className="inline-flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setThresholdTarget(row);
                          setThresholdVal(String(row.low_stock_threshold));
                        }}
                      >
                        Alert ({row.low_stock_threshold})
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setAdjustTarget(row)}
                      >
                        Adjust
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(adjustTarget)}
        onOpenChange={(o) => !o && setAdjustTarget(null)}
        title={`Adjust ${adjustTarget?.sku ?? ""}`}
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <Select
            label="Adjustment type"
            value={adjType}
            onChange={(e) => setAdjType(e.target.value as typeof adjType)}
            options={[
              { value: "adjustment", label: "Recount / manual adjustment" },
              { value: "write_off", label: "Damaged / write-off (hits P&L)" },
              { value: "correction", label: "Correction" },
            ]}
          />
          <Input
            label="Quantity delta (+ or -)"
            type="number"
            value={qtyDelta}
            onChange={(e) => setQtyDelta(e.target.value)}
            required
          />
          <Input
            label="Reason (mandatory)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <Button type="submit" fullWidth>
            Confirm adjustment
          </Button>
        </form>
      </Modal>

      <Modal
        open={Boolean(thresholdTarget)}
        onOpenChange={(o) => !o && setThresholdTarget(null)}
        title={`Low-stock threshold: ${thresholdTarget?.sku ?? ""}`}
      >
        <form onSubmit={handleUpdateThreshold} className="space-y-4">
          <Input
            label="Alert when available stock is at or below"
            type="number"
            min={0}
            value={thresholdVal}
            onChange={(e) => setThresholdVal(e.target.value)}
            required
          />
          <Button type="submit" fullWidth>
            Save threshold
          </Button>
        </form>
      </Modal>
    </div>
  );
}
