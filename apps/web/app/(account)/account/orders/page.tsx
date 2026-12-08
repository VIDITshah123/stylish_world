"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { formatInr, formatIstDate } from "@stylish-world/shared";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";

function statusTone(status: string): BadgeTone {
  if (status === "confirmed" || status === "delivered") return "sage";
  if (status === "packed" || status === "shipped") return "slate";
  if (status === "cancelled" || status === "rto") return "brick";
  return "ochre";
}

export default function AccountOrdersPage() {
  const ordersQuery = useQuery({
    queryKey: ["my-orders"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          order_no: string;
          status: string;
          payment_method: string;
          total_paise: number;
          placed_at: string;
        }>;
      }>("/api/v1/me/orders"),
  });

  const orders = ordersQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-[32px] font-normal text-ink">Orders</h1>

      {orders.length === 0 ? (
        <div className="border border-mist px-6 py-12 text-center">
          <p className="text-[15px] text-pewter">
            No orders yet. Explore the new arrivals.
          </p>
          <div className="mt-5">
            <Link href="/c/clothing">
              <Button variant="secondary">Explore new arrivals</Button>
            </Link>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-mist border-t border-mist">
          {orders.map((o) => (
            <li
              key={o.id}
              className="flex flex-wrap items-center justify-between gap-4 py-4"
            >
              <div>
                <Link
                  href={`/account/orders/${o.order_no}`}
                  className="text-[16px] font-medium text-ink hover:underline"
                >
                  {o.order_no}
                </Link>
                <p className="text-[13px] text-pewter">
                  {formatIstDate(o.placed_at)} ·{" "}
                  {o.payment_method.toUpperCase()}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <Badge tone={statusTone(o.status)}>
                  {o.status.replace(/_/g, " ")}
                </Badge>
                <span className="font-medium tabular-nums text-ink">
                  {formatInr(o.total_paise)}
                </span>
                <Link
                  href={`/account/orders/${o.order_no}`}
                  className="text-[14px] text-ink underline underline-offset-4"
                >
                  View
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
