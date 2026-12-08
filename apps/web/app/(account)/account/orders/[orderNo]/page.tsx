"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Check, Download } from "lucide-react";
import { formatInr, formatIstDateTime } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

const TIMELINE_STEPS = [
  { key: "placed", label: "Placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
] as const;

export default function CustomerOrderDetailPage() {
  const { orderNo } = useParams<{ orderNo: string }>();
  const { showToast } = useToast();
  const [cancelling, setCancelling] = React.useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false);
  const [reviewItem, setReviewItem] = React.useState<{
    id: string;
    name: string;
  } | null>(null);
  const [rating, setRating] = React.useState(5);
  const [reviewTitle, setReviewTitle] = React.useState("");
  const [reviewBody, setReviewBody] = React.useState("");

  const q = useQuery({
    queryKey: ["my-order", orderNo],
    queryFn: () =>
      apiFetch<{
        order: {
          id: string;
          order_no: string;
          status: string;
          payment_method: string;
          payment_status: string;
          subtotal_paise: number;
          discount_paise: number;
          shipping_paise: number;
          cod_fee_paise: number;
          tax_paise: number;
          total_paise: number;
          invoice_no: string | null;
          placed_at: string;
          confirmed_at: string | null;
          shipped_at: string | null;
          delivered_at: string | null;
          shippingAddress: {
            fullName: string;
            phone: string;
            line1: string;
            city: string;
            stateCode: string;
            pincode: string;
          };
        };
        items: Array<{
          id: string;
          sku: string;
          product_name: string;
          variant_title: string | null;
          image_url: string | null;
          qty: number;
          line_total_paise: number;
        }>;
        shipments: Array<{
          courier: string;
          awb: string | null;
          tracking_url: string | null;
        }>;
      }>(`/api/v1/me/orders/${orderNo}`),
  });

  if (q.isLoading) {
    return <p className="text-[15px] text-pewter">Loading order details...</p>;
  }
  if (!q.data) {
    return <p className="text-[15px] text-brick">Order not found.</p>;
  }

  const { order, items, shipments } = q.data;
  const canCancel = [
    "pending_payment",
    "awaiting_verification",
    "confirmed",
    "packed",
  ].includes(order.status);
  const canReturn =
    order.status === "delivered" || order.status === "partially_returned";

  const currentIdx =
    order.status === "delivered" ||
    order.status === "partially_returned" ||
    order.status === "returned"
      ? 4
      : order.status === "shipped"
        ? 3
        : order.status === "packed"
          ? 2
          : order.status === "confirmed"
            ? 1
            : 0;

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await apiFetch(`/api/v1/me/orders/${orderNo}/cancel`, {
        method: "POST",
        json: {},
      });
      setCancelConfirmOpen(false);
      showToast({ message: `Order ${orderNo} cancelled` });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to cancel order",
        isError: true,
      });
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewItem) return;
    try {
      await apiFetch("/api/v1/me/reviews", {
        method: "POST",
        json: {
          orderItemId: reviewItem.id,
          rating,
          title: reviewTitle || undefined,
          body: reviewBody || undefined,
        },
      });
      showToast({ message: "Review submitted for moderation" });
      setReviewItem(null);
      setReviewTitle("");
      setReviewBody("");
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to submit review",
        isError: true,
      });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-mist pb-4">
        <div>
          <h1 className="font-display text-[32px] font-normal text-ink">
            {order.order_no}
          </h1>
          <p className="text-[13px] text-pewter">
            Placed {formatIstDateTime(order.placed_at)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={order.status === "cancelled" ? "brick" : "sage"}>
            {order.status.replace(/_/g, " ")}
          </Badge>
          {order.invoice_no ? (
            <a
              href={`/api/v1/me/orders/${order.order_no}/invoice`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-ink px-4 text-[14px] font-medium text-ink hover:bg-fog"
            >
              <Download className="h-4 w-4" />
              Invoice PDF
            </a>
          ) : null}
        </div>
      </div>

      {/* Vertical Rule Timeline (UI_UX §6.7 & §9) */}
      {order.status !== "cancelled" ? (
        <ol className="relative ml-2 space-y-5 border-l border-mist pl-6">
          {TIMELINE_STEPS.map((st, idx) => {
            const done = idx < currentIdx || (idx === 4 && currentIdx === 4);
            const current = idx === currentIdx && order.status !== "delivered";
            return (
              <li key={st.key} className="relative">
                <span
                  className={`absolute -left-[30px] top-1 flex h-[11px] w-[11px] items-center justify-center rounded-full ${
                    done
                      ? "bg-sage-deep text-paper"
                      : current
                        ? "bg-ink"
                        : "bg-stone"
                  }`}
                >
                  {done ? <Check className="h-2.5 w-2.5" /> : null}
                </span>
                <p
                  className={`text-[14px] ${current || done ? "font-medium text-ink" : "text-pewter"}`}
                >
                  {st.label}
                </p>
              </li>
            );
          })}
        </ol>
      ) : null}

      {shipments.length > 0 ? (
        <div className="border border-mist p-4 text-[14px]">
          <p className="font-medium text-ink">Shipment</p>
          {shipments.map((s, idx) => (
            <p key={idx} className="mt-1 text-graphite">
              {s.courier} · AWB: <strong>{s.awb}</strong>
              {s.tracking_url ? (
                <>
                  {" "}
                  ·{" "}
                  <a
                    href={s.tracking_url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    Track parcel
                  </a>
                </>
              ) : null}
            </p>
          ))}
        </div>
      ) : null}

      {/* Items */}
      <div className="divide-y divide-mist border-y border-mist">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-4 py-4"
          >
            <div className="flex items-center gap-3">
              <img
                src={item.image_url ?? "/api/v1/media/placeholder/clothing"}
                alt={item.product_name}
                className="h-16 w-14 bg-fog object-cover"
              />
              <div>
                <p className="font-medium text-ink">{item.product_name}</p>
                <p className="text-[13px] text-pewter">
                  {item.variant_title ? `${item.variant_title} · ` : ""}Qty{" "}
                  {item.qty}
                </p>
                {canReturn ? (
                  <button
                    type="button"
                    onClick={() =>
                      setReviewItem({ id: item.id, name: item.product_name })
                    }
                    className="mt-1 text-[13px] text-ink underline"
                  >
                    Rate your purchase
                  </button>
                ) : null}
              </div>
            </div>
            <span className="font-medium tabular-nums text-ink">
              {formatInr(item.line_total_paise)}
            </span>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-3">
        {canCancel ? (
          <Button
            variant="destructive"
            onClick={() => setCancelConfirmOpen(true)}
          >
            Cancel order
          </Button>
        ) : null}
        {canReturn ? (
          <Link href={`/account/orders/${order.order_no}/return`}>
            <Button variant="secondary">Request return or exchange</Button>
          </Link>
        ) : null}
      </div>

      <Modal
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title={`Cancel order ${order.order_no}?`}
      >
        <p className="text-[14px] text-graphite">
          Stock will be released immediately and any prepaid amount will be
          refunded to your original payment method.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button
            variant="secondary"
            onClick={() => setCancelConfirmOpen(false)}
          >
            Keep order
          </Button>
          <Button
            variant="destructive"
            loading={cancelling}
            onClick={() => void handleCancel()}
          >
            Cancel order
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(reviewItem)}
        onOpenChange={(o) => !o && setReviewItem(null)}
        title={`Review ${reviewItem?.name ?? ""}`}
      >
        <form onSubmit={handleSubmitReview} className="space-y-4">
          <div>
            <label className="block text-[14px] font-medium text-graphite">
              Rating
            </label>
            <div className="mt-1 flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`h-11 w-11 rounded-control border ${
                    rating >= n
                      ? "border-ink bg-ink text-paper"
                      : "border-mist text-pewter"
                  }`}
                >
                  {n}★
                </button>
              ))}
            </div>
          </div>
          <Input
            label="Headline (optional)"
            value={reviewTitle}
            onChange={(e) => setReviewTitle(e.target.value)}
          />
          <Input
            label="Your experience"
            value={reviewBody}
            onChange={(e) => setReviewBody(e.target.value)}
          />
          <Button type="submit" fullWidth>
            Submit review
          </Button>
        </form>
      </Modal>
    </div>
  );
}
