"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { formatInr, formatIstDateTime } from "@stylish-world/shared";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

function statusTone(status: string): BadgeTone {
  if (status === "confirmed" || status === "delivered") return "sage";
  if (status === "packed" || status === "shipped") return "slate";
  if (status === "cancelled" || status === "rto") return "brick";
  return "ochre";
}

export default function AdminOrdersPage() {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);

  const q = useQuery({
    queryKey: ["admin-orders", statusFilter, search],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (statusFilter) sp.set("status", statusFilter);
      if (search) sp.set("search", search);
      return apiFetch<{
        items: Array<{
          id: string;
          order_no: string;
          channel: string;
          status: string;
          payment_method: string;
          payment_status: string;
          total_paise: number;
          placed_at: string;
          customer_name: string | null;
          awb: string | null;
        }>;
      }>(`/api/v1/admin/orders?${sp.toString()}`);
    },
  });

  const handleBulkPack = async () => {
    if (selectedIds.length === 0) return;
    const res = await apiFetch<{ packedCount: number }>(
      "/api/v1/admin/orders/bulk-pack",
      {
        method: "POST",
        json: { orderIds: selectedIds },
      },
    );
    showToast({ message: `Marked ${res.packedCount} order(s) packed` });
    setSelectedIds([]);
    await q.refetch();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[22px] font-medium text-ink">Orders</h1>
        <Link href="/admin/orders/new">
          <Button>New offline order</Button>
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border border-mist bg-paper p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order #, name, phone..."
            className="h-[40px] rounded-control border border-mist px-3 text-[13px] focus:border-ink focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-[40px] rounded-control border border-mist bg-paper px-3 text-[13px]"
          >
            <option value="">All statuses</option>
            <option value="awaiting_verification">Awaiting COD verify</option>
            <option value="confirmed">Confirmed</option>
            <option value="packed">Packed</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {selectedIds.length > 0 ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void handleBulkPack()}
          >
            Mark {selectedIds.length} packed
          </Button>
        ) : null}
      </div>

      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-mist text-[12px] text-pewter">
              <th className="w-10 px-3 py-3" />
              <th className="px-3 py-3 font-medium">Order</th>
              <th className="px-3 py-3 font-medium">Customer</th>
              <th className="px-3 py-3 font-medium">Channel</th>
              <th className="px-3 py-3 font-medium">Payment</th>
              <th className="px-3 py-3 font-medium">Status</th>
              <th className="px-3 py-3 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-pewter">
                  No orders match these filters.
                </td>
              </tr>
            ) : (
              (q.data?.items ?? []).map((o) => (
                <tr key={o.id} className="h-[48px] hover:bg-fog">
                  <td className="px-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(o.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked
                            ? [...prev, o.id]
                            : prev.filter((x) => x !== o.id),
                        )
                      }
                      aria-label={`Select ${o.order_no}`}
                      className="h-4 w-4 accent-ink"
                    />
                  </td>
                  <td className="px-3 font-medium">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="text-ink hover:underline"
                    >
                      {o.order_no}
                    </Link>
                    <p className="text-[11px] text-pewter">
                      {formatIstDateTime(o.placed_at)}
                    </p>
                  </td>
                  <td className="px-3">{o.customer_name ?? "Guest"}</td>
                  <td className="px-3 capitalize text-pewter">{o.channel}</td>
                  <td className="px-3">
                    <Badge
                      tone={o.payment_method === "cod" ? "ochre" : "neutral"}
                    >
                      {o.payment_method.toUpperCase()} · {o.payment_status}
                    </Badge>
                  </td>
                  <td className="px-3">
                    <Badge tone={statusTone(o.status)}>
                      {o.status.replace(/_/g, " ")}
                    </Badge>
                  </td>
                  <td className="px-3 text-right font-medium tabular-nums text-ink">
                    {formatInr(o.total_paise)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
