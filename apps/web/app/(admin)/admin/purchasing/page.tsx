"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { formatInr } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminPurchasingPage() {
  const { showToast } = useToast();
  const [supName, setSupName] = React.useState("");
  const [supContact, setSupContact] = React.useState("");
  const [supplierId, setSupplierId] = React.useState("");
  const [variantId, setVariantId] = React.useState("");
  const [qty, setQty] = React.useState("20");
  const [costRupees, setCostRupees] = React.useState("950");

  const supQ = useQuery({
    queryKey: ["admin-suppliers"],
    queryFn: () =>
      apiFetch<{
        items: Array<{ id: string; name: string; contact: string | null }>;
      }>("/api/v1/admin/suppliers"),
  });
  const poQ = useQuery({
    queryKey: ["admin-pos"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          po_no: string;
          supplier_name: string;
          status: string;
          total_paise: number;
        }>;
      }>("/api/v1/admin/purchase-orders"),
  });
  const invQ = useQuery({
    queryKey: ["admin-inv-po"],
    queryFn: () =>
      apiFetch<{
        items: Array<{ variant_id: string; sku: string; product_name: string }>;
      }>("/api/v1/admin/inventory"),
  });

  React.useEffect(() => {
    if (!supplierId && supQ.data?.items[0])
      setSupplierId(supQ.data.items[0].id);
    if (!variantId && invQ.data?.items[0])
      setVariantId(invQ.data.items[0].variant_id);
  }, [supQ.data, invQ.data, supplierId, variantId]);

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/admin/suppliers", {
      method: "POST",
      json: { name: supName, contact: supContact || undefined },
    });
    setSupName("");
    setSupContact("");
    showToast({ message: "Supplier added" });
    await supQ.refetch();
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/admin/purchase-orders", {
      method: "POST",
      json: {
        supplierId,
        items: [
          {
            variantId,
            qtyOrdered: Number(qty),
            unitCostPaise: Math.round(Number(costRupees) * 100),
          },
        ],
      },
    });
    showToast({ message: "Purchase order created" });
    await poQ.refetch();
  };

  const handleReceive = async (id: string) => {
    await apiFetch(`/api/v1/admin/purchase-orders/${id}/receive`, {
      method: "POST",
    });
    showToast({ message: "PO received & stock-in ledger updated" });
    await poQ.refetch();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-[22px] font-medium text-ink">
        Suppliers &amp; purchase orders (P1)
      </h1>

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleAddSupplier}
          className="space-y-3 border border-mist bg-paper p-5"
        >
          <h2 className="font-medium text-ink">Add supplier</h2>
          <Input
            label="Supplier name"
            value={supName}
            onChange={(e) => setSupName(e.target.value)}
            required
          />
          <Input
            label="Contact / phone / email"
            value={supContact}
            onChange={(e) => setSupContact(e.target.value)}
          />
          <Button type="submit" variant="secondary">
            Save supplier
          </Button>
        </form>

        <form
          onSubmit={handleCreatePo}
          className="space-y-3 border border-mist bg-paper p-5"
        >
          <h2 className="font-medium text-ink">Create purchase order</h2>
          <Select
            label="Supplier"
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            options={(supQ.data?.items ?? []).map((s) => ({
              value: s.id,
              label: s.name,
            }))}
          />
          <Select
            label="Variant"
            value={variantId}
            onChange={(e) => setVariantId(e.target.value)}
            options={(invQ.data?.items ?? []).map((v) => ({
              value: v.variant_id,
              label: `${v.product_name} (${v.sku})`,
            }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Qty"
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
            <Input
              label="Unit cost (₹)"
              type="number"
              min={0}
              value={costRupees}
              onChange={(e) => setCostRupees(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={!supplierId}>
            Create PO
          </Button>
        </form>
      </div>

      <div className="border border-mist bg-paper">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3">PO #</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(poQ.data?.items ?? []).map((po) => (
              <tr key={po.id} className="h-[46px]">
                <td className="px-4 font-medium text-ink">{po.po_no}</td>
                <td className="px-4">{po.supplier_name}</td>
                <td className="px-4">
                  <Badge tone={po.status === "received" ? "sage" : "ochre"}>
                    {po.status}
                  </Badge>
                </td>
                <td className="px-4 text-right">{formatInr(po.total_paise)}</td>
                <td className="px-4 text-right">
                  {po.status !== "received" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleReceive(po.id)}
                    >
                      Receive stock
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
