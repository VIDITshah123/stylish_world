"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { formatInr } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminCustomersPage() {
  const { showToast } = useToast();
  const [search, setSearch] = React.useState("");

  const q = useQuery({
    queryKey: ["admin-customers", search],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          email: string;
          name: string | null;
          phone: string | null;
          status: string;
          order_count: number;
          lifetime_value_paise: number;
        }>;
      }>(
        `/api/v1/admin/customers${search ? `?search=${encodeURIComponent(search)}` : ""}`,
      ),
  });

  const handleBlock = async (id: string, currentlyBlocked: boolean) => {
    await apiFetch(`/api/v1/admin/customers/${id}/block`, {
      method: "POST",
      json: { blocked: !currentlyBlocked },
    });
    showToast({
      message: currentlyBlocked ? "Customer unblocked" : "Customer blocked",
    });
    await q.refetch();
  };

  return (
    <div className="space-y-5">
      <h1 className="text-[22px] font-medium text-ink">Customers (P1)</h1>

      <div className="border border-mist bg-paper p-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, phone..."
          className="h-[40px] w-full max-w-[320px] rounded-control border border-mist px-3 text-[13px]"
        />
      </div>

      <div className="border border-mist bg-paper">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3 text-right">Orders</th>
              <th className="px-4 py-3 text-right">Lifetime value</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((c) => (
              <tr key={c.id} className="h-[46px]">
                <td className="px-4">
                  <p className="font-medium text-ink">{c.name ?? "Customer"}</p>
                  <p className="text-[12px] text-pewter">{c.email}</p>
                </td>
                <td className="px-4 text-pewter">{c.phone ?? "—"}</td>
                <td className="px-4 text-right">{c.order_count}</td>
                <td className="px-4 text-right font-medium text-ink">
                  {formatInr(c.lifetime_value_paise)}
                </td>
                <td className="px-4">
                  <Badge tone={c.status === "active" ? "sage" : "brick"}>
                    {c.status}
                  </Badge>
                </td>
                <td className="px-4 text-right">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void handleBlock(c.id, c.status === "blocked")
                    }
                  >
                    {c.status === "blocked" ? "Unblock" : "Block"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
