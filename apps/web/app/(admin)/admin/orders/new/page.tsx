"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { formatInr, INDIAN_STATE_CODES } from "@stylish-world/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function ManualOrderPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [channel, setChannel] = React.useState<
    "instagram" | "whatsapp" | "phone" | "store"
  >("instagram");
  const [paymentMethod, setPaymentMethod] = React.useState<"online" | "cod">(
    "online",
  );
  const [customerName, setCustomerName] = React.useState("");
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [line1, setLine1] = React.useState("");
  const [city, setCity] = React.useState("");
  const [stateCode, setStateCode] = React.useState("24");
  const [pincode, setPincode] = React.useState("380009");
  const [variantId, setVariantId] = React.useState("");
  const [qty, setQty] = React.useState("1");
  const [saving, setSaving] = React.useState(false);

  const invQuery = useQuery({
    queryKey: ["admin-inv-for-manual"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          variant_id: string;
          sku: string;
          product_name: string;
          price_paise: number;
          available: number;
        }>;
      }>("/api/v1/admin/inventory"),
  });

  React.useEffect(() => {
    if (!variantId && invQuery.data?.items[0]) {
      setVariantId(invQuery.data.items[0].variant_id);
    }
  }, [invQuery.data, variantId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ id: string; orderNo: string }>(
        "/api/v1/admin/orders",
        {
          method: "POST",
          json: {
            channel,
            customerName,
            customerPhone,
            paymentMethod,
            markPaid: paymentMethod === "online",
            shippingAddress: {
              fullName: customerName,
              phone: customerPhone,
              line1,
              city,
              stateCode,
              pincode,
            },
            items: [{ variantId, qty: Number(qty) || 1 }],
          },
        },
      );
      showToast({ message: `Created ${res.orderNo}` });
      router.push(`/admin/orders/${res.id}`);
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to create manual order",
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[680px] space-y-6">
      <h1 className="text-[22px] font-medium text-ink">
        New offline / manual order
      </h1>
      <form
        onSubmit={handleSubmit}
        className="space-y-4 border border-mist bg-paper p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value as typeof channel)}
            options={[
              { value: "instagram", label: "Instagram" },
              { value: "whatsapp", label: "WhatsApp" },
              { value: "phone", label: "Phone" },
              { value: "store", label: "Store" },
            ]}
          />
          <Select
            label="Payment method"
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as typeof paymentMethod)
            }
            options={[
              { value: "online", label: "Prepaid / UPI / Bank transfer" },
              { value: "cod", label: "Cash on Delivery" },
            ]}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Customer name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            required
          />
          <Input
            label="Mobile number"
            placeholder="9876543210"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            required
          />
        </div>
        <Input
          label="Delivery address"
          value={line1}
          onChange={(e) => setLine1(e.target.value)}
          required
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="City"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            required
          />
          <Select
            label="State"
            value={stateCode}
            onChange={(e) => setStateCode(e.target.value)}
            options={Object.entries(INDIAN_STATE_CODES).map(([code, name]) => ({
              value: code,
              label: name,
            }))}
          />
          <Input
            label="PIN code"
            maxLength={6}
            value={pincode}
            onChange={(e) => setPincode(e.target.value)}
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Select
              label="Product variant"
              value={variantId}
              onChange={(e) => setVariantId(e.target.value)}
              options={(invQuery.data?.items ?? []).map((v) => ({
                value: v.variant_id,
                label: `${v.product_name} (${v.sku}) · ${formatInr(v.price_paise)} · Avail ${v.available}`,
              }))}
            />
          </div>
          <Input
            label="Qty"
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            required
          />
        </div>

        <Button type="submit" loading={saving}>
          Create &amp; commit stock
        </Button>
      </form>
    </div>
  );
}
