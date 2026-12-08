"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function ReturnRequestPage() {
  const { orderNo } = useParams<{ orderNo: string }>();
  const router = useRouter();
  const { showToast } = useToast();

  const [kind, setKind] = React.useState<"return" | "exchange">("return");
  const [reasonCode, setReasonCode] = React.useState("size_issue");
  const [reasonText, setReasonText] = React.useState("");
  const [selectedItemIds, setSelectedItemIds] = React.useState<
    Record<string, number>
  >({});
  const [submitting, setSubmitting] = React.useState(false);

  const q = useQuery({
    queryKey: ["my-order", orderNo],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          product_name: string;
          variant_title: string | null;
          qty: number;
          returned_qty: number;
        }>;
      }>(`/api/v1/me/orders/${orderNo}`),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = Object.entries(selectedItemIds)
      .filter(([, qty]) => qty > 0)
      .map(([orderItemId, qty]) => ({ orderItemId, qty }));
    if (items.length === 0) {
      showToast({
        message: "Select at least one item to return.",
        isError: true,
      });
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch(`/api/v1/me/orders/${orderNo}/returns`, {
        method: "POST",
        json: { kind, reasonCode, reasonText: reasonText || undefined, items },
      });
      showToast({ message: "Return request submitted" });
      router.push(`/account/orders/${orderNo}`);
    } catch (err) {
      showToast({
        message:
          err instanceof Error
            ? err.message
            : "Unable to submit return request",
        isError: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[600px] space-y-6">
      <h1 className="font-display text-[32px] font-normal text-ink">
        Return or exchange ({orderNo})
      </h1>

      <Banner tone="info">
        Unworn items with original tags may be returned within 7 days of
        delivery. Perfumes are returnable only if factory-sealed.
      </Banner>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Select
          label="Request type"
          value={kind}
          onChange={(e) => setKind(e.target.value as "return" | "exchange")}
          options={[
            { value: "return", label: "Return for refund" },
            { value: "exchange", label: "Exchange for another size/variant" },
          ]}
        />

        <div className="space-y-2">
          <p className="text-[14px] font-medium text-graphite">Select items</p>
          {(q.data?.items ?? []).map((item) => {
            const eligibleQty = item.qty - item.returned_qty;
            if (eligibleQty <= 0) return null;
            const checked = (selectedItemIds[item.id] ?? 0) > 0;
            return (
              <label
                key={item.id}
                className="flex cursor-pointer items-center justify-between border border-mist p-3.5"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelectedItemIds((prev) => ({
                        ...prev,
                        [item.id]: e.target.checked ? eligibleQty : 0,
                      }))
                    }
                    className="h-5 w-5 accent-ink"
                  />
                  <div>
                    <p className="font-medium text-ink">{item.product_name}</p>
                    <p className="text-[13px] text-pewter">
                      {item.variant_title}
                    </p>
                  </div>
                </div>
                <span className="text-[13px] text-pewter">
                  Qty {eligibleQty}
                </span>
              </label>
            );
          })}
        </div>

        <Select
          label="Reason"
          value={reasonCode}
          onChange={(e) => setReasonCode(e.target.value)}
          options={[
            { value: "size_issue", label: "Size or fit issue" },
            { value: "damaged", label: "Damaged or defective item" },
            {
              value: "not_as_described",
              label: "Different from photos/description",
            },
            { value: "changed_mind", label: "Changed mind" },
          ]}
        />

        <Input
          label="Additional notes (optional)"
          value={reasonText}
          onChange={(e) => setReasonText(e.target.value)}
        />

        <Button type="submit" fullWidth loading={submitting}>
          Submit request
        </Button>
      </form>
    </div>
  );
}
