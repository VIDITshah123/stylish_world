"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { formatInr } from "@stylish-world/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminStockInPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [variantId, setVariantId] = React.useState("");
  const [qty, setQty] = React.useState("10");
  const [unitCostRupees, setUnitCostRupees] = React.useState("1000");
  const [reason, setReason] = React.useState("Supplier batch received");
  const [saving, setSaving] = React.useState(false);

  const q = useQuery({
    queryKey: ["admin-inventory-all"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          variant_id: string;
          sku: string;
          product_name: string;
          avg_cost_paise?: number;
        }>;
      }>("/api/v1/admin/inventory"),
  });

  React.useEffect(() => {
    if (!variantId && q.data?.items[0])
      setVariantId(q.data.items[0].variant_id);
  }, [q.data, variantId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{
        newOnHand: number;
        newAvgCostPaise: number;
      }>("/api/v1/admin/inventory/stock-in", {
        method: "POST",
        json: {
          variantId,
          qty: Number(qty),
          unitCostPaise: Math.round(Number(unitCostRupees) * 100),
          reason,
        },
      });
      showToast({
        message: `Stock-in recorded · New WAC ${formatInr(res.newAvgCostPaise)}`,
      });
      router.push("/admin/inventory");
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Stock-in failed",
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[560px] space-y-6">
      <h1 className="text-[22px] font-medium text-ink">
        Receive stock (Stock-in)
      </h1>
      <form
        onSubmit={handleSubmit}
        className="space-y-4 border border-mist bg-paper p-6"
      >
        <Select
          label="Variant"
          value={variantId}
          onChange={(e) => setVariantId(e.target.value)}
          options={(q.data?.items ?? []).map((i) => ({
            value: i.variant_id,
            label: `${i.product_name} (${i.sku})`,
          }))}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Quantity received"
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            required
          />
          <Input
            label="Unit purchase cost (₹)"
            type="number"
            min={0}
            step="0.01"
            value={unitCostRupees}
            onChange={(e) => setUnitCostRupees(e.target.value)}
            required
          />
        </div>
        <Input
          label="Note / reference"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <Button type="submit" loading={saving}>
          Confirm stock-in &amp; update WAC
        </Button>
      </form>
    </div>
  );
}
