"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { formatInr } from "@stylish-world/shared";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function OrderConfirmationPage() {
  const params = useParams<{ orderNo: string }>();
  const orderNo = params.orderNo;
  const { showToast } = useToast();

  const orderQuery = useQuery({
    queryKey: ["my-order", orderNo],
    queryFn: () =>
      apiFetch<{
        order: {
          order_no: string;
          status: string;
          payment_method: string;
          total_paise: number;
          shippingAddress: { fullName: string; city: string; pincode: string };
        };
      }>(`/api/v1/me/orders/${orderNo}`),
  });

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(orderNo);
    showToast({ message: `Copied ${orderNo}` });
  };

  return (
    <div className="mx-auto max-w-[640px] px-4 py-14 text-center">
      <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-sage-tint text-sage-deep">
        <Check className="h-6 w-6" />
      </div>
      <h1 className="font-display text-[34px] font-normal text-ink md:text-[44px]">
        Thank you for your order
      </h1>
      <div className="mt-4 inline-flex items-center gap-2 border border-mist px-4 py-2 text-[15px] tabular-nums text-ink">
        <span>{orderNo}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Copy order number"
          className="text-pewter hover:text-ink"
        >
          <Copy className="h-4 w-4" />
        </button>
      </div>

      {orderQuery.data ? (
        <div className="mt-8 border border-mist p-6 text-left text-[15px]">
          <div className="flex justify-between py-1">
            <span className="text-pewter">Status</span>
            <span className="capitalize text-ink">
              {orderQuery.data.order.status.replace(/_/g, " ")}
            </span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-pewter">Delivering to</span>
            <span className="text-ink">
              {orderQuery.data.order.shippingAddress.fullName},{" "}
              {orderQuery.data.order.shippingAddress.city} —{" "}
              {orderQuery.data.order.shippingAddress.pincode}
            </span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-pewter">Total</span>
            <span className="font-medium tabular-nums text-ink">
              {formatInr(orderQuery.data.order.total_paise)}
            </span>
          </div>
        </div>
      ) : null}

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href={`/account/orders/${orderNo}`}>
          <Button>View order</Button>
        </Link>
        <Link href="/c/clothing">
          <Button variant="secondary">Continue shopping</Button>
        </Link>
      </div>

      <div className="mt-16 flex justify-center">
        <img
          src="/brand/sw-lockup.svg"
          alt="Stylish World"
          className="h-[72px] w-auto opacity-80"
        />
      </div>
    </div>
  );
}
