"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { formatInr } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminReturnsPage() {
  const { showToast } = useToast();
  const q = useQuery({
    queryKey: ["admin-returns"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          order_id: string;
          order_no: string;
          kind: string;
          status: string;
          reason_code: string;
          reason_text: string | null;
          payment_method: string;
          items: Array<{
            id: string;
            product_name: string;
            sku: string;
            qty: number;
            line_total_paise: number;
            ordered_qty: number;
          }>;
        }>;
      }>("/api/v1/admin/returns"),
  });

  const act = async (url: string, msg: string, body?: unknown) => {
    try {
      await apiFetch(url, { method: "POST", json: body ?? {} });
      showToast({ message: msg });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Action failed",
        isError: true,
      });
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-[22px] font-medium text-ink">
        Returns &amp; exchanges
      </h1>

      <div className="space-y-4">
        {(q.data?.items ?? []).length === 0 ? (
          <div className="border border-mist bg-paper p-8 text-center text-pewter">
            No return requests in queue.
          </div>
        ) : (
          (q.data?.items ?? []).map((r) => {
            const refundEstimate = r.items.reduce(
              (s, i) =>
                s +
                Math.round(
                  (i.line_total_paise * i.qty) / Math.max(1, i.ordered_qty),
                ),
              0,
            );
            return (
              <div
                key={r.id}
                className="space-y-3 border border-mist bg-paper p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">
                      {r.order_no} ·{" "}
                      <span className="capitalize">{r.kind}</span>
                    </p>
                    <p className="text-[13px] text-pewter">
                      Reason: {r.reason_code}{" "}
                      {r.reason_text ? `— ${r.reason_text}` : ""}
                    </p>
                  </div>
                  <Badge>{r.status}</Badge>
                </div>

                <ul className="divide-y divide-mist border-y border-mist text-[13px]">
                  {r.items.map((i) => (
                    <li key={i.id} className="flex justify-between py-2">
                      <span>
                        {i.qty} × {i.product_name} ({i.sku})
                      </span>
                      <span className="tabular-nums">
                        {formatInr(i.line_total_paise)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-2">
                  {r.status === "requested" ? (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          void act(
                            `/api/v1/admin/returns/${r.id}/approve`,
                            "Return approved",
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          void act(
                            `/api/v1/admin/returns/${r.id}/reject`,
                            "Return rejected",
                            { reason: "Outside return policy" },
                          )
                        }
                      >
                        Reject
                      </Button>
                    </>
                  ) : null}
                  {r.status === "approved" ? (
                    <Button
                      size="sm"
                      onClick={() =>
                        void act(
                          `/api/v1/admin/returns/${r.id}/receive`,
                          "Marked received",
                        )
                      }
                    >
                      Mark received
                    </Button>
                  ) : null}
                  {r.status === "received" ? (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          void act(
                            `/api/v1/admin/returns/${r.id}/qc`,
                            "QC passed & restocked",
                            {
                              results: r.items.map((i) => ({
                                returnItemId: i.id,
                                condition: "sellable",
                              })),
                            },
                          )
                        }
                      >
                        QC pass (restock)
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          void act(
                            `/api/v1/admin/returns/${r.id}/qc`,
                            "Marked damaged & written off",
                            {
                              results: r.items.map((i) => ({
                                returnItemId: i.id,
                                condition: "damaged",
                              })),
                            },
                          )
                        }
                      >
                        QC fail (write-off)
                      </Button>
                    </>
                  ) : null}
                  {(r.status === "qc_passed" || r.status === "qc_failed") &&
                  refundEstimate > 0 ? (
                    <Button
                      size="sm"
                      onClick={() =>
                        void act(
                          `/api/v1/admin/orders/${r.order_id}/refunds`,
                          "Refund issued",
                          {
                            returnId: r.id,
                            amountPaise: refundEstimate,
                            method:
                              r.payment_method === "cod" ? "upi" : "original",
                          },
                        )
                      }
                    >
                      Issue refund ({formatInr(refundEstimate)})
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
