"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { formatInr, formatIstDateTime } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();

  const [shipOpen, setShipOpen] = React.useState(false);
  const [courier, setCourier] = React.useState("BlueDart");
  const [awb, setAwb] = React.useState("");
  const [trackingUrl, setTrackingUrl] = React.useState("");
  const [courierCostRupees, setCourierCostRupees] = React.useState("85");
  const [gatewayFeeRupees, setGatewayFeeRupees] = React.useState("");
  const [packagingRupees, setPackagingRupees] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const q = useQuery({
    queryKey: ["admin-order", id],
    queryFn: () =>
      apiFetch<{
        order: {
          id: string;
          order_no: string;
          status: string;
          channel: string;
          payment_method: string;
          payment_status: string;
          subtotal_paise: number;
          discount_paise: number;
          shipping_paise: number;
          cod_fee_paise: number;
          tax_paise: number;
          cgst_paise: number;
          sgst_paise: number;
          igst_paise: number;
          total_paise: number;
          gateway_fee_paise?: number | null;
          courier_cost_paise?: number | null;
          packaging_cost_paise?: number | null;
          invoice_no: string | null;
          customer_email: string | null;
          customer_phone: string | null;
          notes: string | null;
          placed_at: string;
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
          qty: number;
          line_total_paise: number;
          unit_cost_paise?: number | null;
        }>;
        shipments: Array<{
          courier: string;
          awb: string | null;
          tracking_url: string | null;
        }>;
        allowedTransitions: string[];
      }>(`/api/v1/admin/orders/${id}`),
  });

  React.useEffect(() => {
    if (q.data?.order) {
      setNotes(q.data.order.notes ?? "");
      if (q.data.order.gateway_fee_paise != null) {
        setGatewayFeeRupees(String(q.data.order.gateway_fee_paise / 100));
      }
      if (q.data.order.courier_cost_paise != null) {
        setCourierCostRupees(String(q.data.order.courier_cost_paise / 100));
      }
      if (q.data.order.packaging_cost_paise != null) {
        setPackagingRupees(String(q.data.order.packaging_cost_paise / 100));
      }
    }
  }, [q.data]);

  if (!q.data) {
    return <p className="text-pewter">Loading order...</p>;
  }

  const { order, items, shipments, allowedTransitions } = q.data;

  const handleTransition = async (toStatus: string) => {
    try {
      await apiFetch(`/api/v1/admin/orders/${id}/transition`, {
        method: "POST",
        json: { toStatus },
      });
      showToast({ message: `Order marked ${toStatus.replace(/_/g, " ")}` });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to update status",
        isError: true,
      });
    }
  };

  const handleAddShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/v1/admin/orders/${id}/shipment`, {
        method: "POST",
        json: {
          courier,
          awb,
          trackingUrl: trackingUrl || null,
          costPaise: courierCostRupees
            ? Math.round(Number(courierCostRupees) * 100)
            : null,
        },
      });
      setShipOpen(false);
      showToast({ message: "Order shipped" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to save shipment",
        isError: true,
      });
    }
  };

  const handleSaveCosts = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/v1/admin/orders/${id}/costs`, {
      method: "PATCH",
      json: {
        gatewayFeePaise: gatewayFeeRupees
          ? Math.round(Number(gatewayFeeRupees) * 100)
          : null,
        courierCostPaise: courierCostRupees
          ? Math.round(Number(courierCostRupees) * 100)
          : null,
        packagingCostPaise: packagingRupees
          ? Math.round(Number(packagingRupees) * 100)
          : null,
      },
    });
    showToast({ message: "Order costs updated" });
    await q.refetch();
  };

  const handleSaveNotes = async () => {
    await apiFetch(`/api/v1/admin/orders/${id}/notes`, {
      method: "POST",
      json: { notes },
    });
    showToast({ message: "Notes saved" });
  };

  const hasCostVisibility = items.some((i) => i.unit_cost_paise !== undefined);
  const totalCogsPaise = items.reduce(
    (s, i) => s + (i.unit_cost_paise ?? 0) * i.qty,
    0,
  );
  const exGstNet = order.total_paise - order.tax_paise;
  const orderProfitPaise =
    exGstNet -
    totalCogsPaise -
    (order.courier_cost_paise ?? 0) -
    (order.gateway_fee_paise ?? 0) -
    (order.packaging_cost_paise ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border border-mist bg-paper p-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[22px] font-medium text-ink">
              {order.order_no}
            </h1>
            <Badge>{order.status.replace(/_/g, " ")}</Badge>
          </div>
          <p className="mt-1 text-[13px] text-pewter">
            Placed {formatIstDateTime(order.placed_at)} · Channel:{" "}
            {order.channel} · Invoice: {order.invoice_no ?? "Pending"}
          </p>
        </div>

        {/* Sticky valid-next-actions bar (UI_UX §7.5) */}
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/v1/admin/orders/${id}/packing-slip`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-control border border-mist px-3 text-[13px] text-ink hover:border-ink"
          >
            Packing slip
          </a>
          <a
            href={`/api/v1/admin/orders/${id}/invoice`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-control border border-mist px-3 text-[13px] text-ink hover:border-ink"
          >
            Invoice PDF
          </a>
          {allowedTransitions.includes("confirmed") ? (
            <Button onClick={() => void handleTransition("confirmed")}>
              Verify COD &amp; confirm
            </Button>
          ) : null}
          {allowedTransitions.includes("packed") ? (
            <Button onClick={() => void handleTransition("packed")}>
              Mark packed
            </Button>
          ) : null}
          {allowedTransitions.includes("shipped") ? (
            <Button onClick={() => setShipOpen(true)}>Add shipment</Button>
          ) : null}
          {allowedTransitions.includes("delivered") ? (
            <Button onClick={() => void handleTransition("delivered")}>
              Mark delivered
            </Button>
          ) : null}
          {allowedTransitions.includes("cancelled") ? (
            <Button
              variant="destructive"
              onClick={() => void handleTransition("cancelled")}
            >
              Cancel order
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="border border-mist bg-paper p-5">
            <h2 className="mb-3 font-medium text-ink">Items</h2>
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-mist text-pewter">
                  <th className="py-2">Product</th>
                  <th className="py-2">SKU</th>
                  <th className="py-2 text-right">Qty</th>
                  {hasCostVisibility ? (
                    <th className="py-2 text-right">Cost</th>
                  ) : null}
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist tabular-nums">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5">
                      <p className="font-medium text-ink">
                        {item.product_name}
                      </p>
                      <p className="text-[12px] text-pewter">
                        {item.variant_title}
                      </p>
                    </td>
                    <td className="py-2.5 text-pewter">{item.sku}</td>
                    <td className="py-2.5 text-right">{item.qty}</td>
                    {hasCostVisibility ? (
                      <td className="py-2.5 text-right text-pewter">
                        {item.unit_cost_paise !== null &&
                        item.unit_cost_paise !== undefined
                          ? formatInr(item.unit_cost_paise)
                          : "Missing"}
                      </td>
                    ) : null}
                    <td className="py-2.5 text-right font-medium text-ink">
                      {formatInr(item.line_total_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 space-y-1.5 border-t border-mist pt-4 text-[13px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-pewter">Subtotal</span>
                <span>{formatInr(order.subtotal_paise)}</span>
              </div>
              {order.discount_paise > 0 ? (
                <div className="flex justify-between text-sage-deep">
                  <span>Discount</span>
                  <span>−{formatInr(order.discount_paise)}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-pewter">Shipping + COD</span>
                <span>
                  {formatInr(order.shipping_paise + order.cod_fee_paise)}
                </span>
              </div>
              <div className="flex justify-between text-pewter">
                <span>
                  Included GST (CGST {formatInr(order.cgst_paise)} / SGST{" "}
                  {formatInr(order.sgst_paise)} / IGST{" "}
                  {formatInr(order.igst_paise)})
                </span>
                <span>{formatInr(order.tax_paise)}</span>
              </div>
              <div className="flex justify-between border-t border-mist pt-2 text-[15px] font-medium text-ink">
                <span>Grand total</span>
                <span>{formatInr(order.total_paise)}</span>
              </div>
            </div>
          </div>

          {hasCostVisibility ? (
            <form
              onSubmit={handleSaveCosts}
              className="border border-mist bg-paper p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-medium text-ink">
                  Order profit &amp; actual costs
                </h2>
                <span
                  className={`font-medium tabular-nums ${
                    orderProfitPaise < 0 ? "text-brick" : "text-sage-deep"
                  }`}
                >
                  Est. profit: {formatInr(orderProfitPaise)}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  label="Courier cost (₹)"
                  value={courierCostRupees}
                  onChange={(e) => setCourierCostRupees(e.target.value)}
                />
                <Input
                  label="Gateway fee (₹)"
                  value={gatewayFeeRupees}
                  onChange={(e) => setGatewayFeeRupees(e.target.value)}
                />
                <Input
                  label="Packaging cost (₹)"
                  value={packagingRupees}
                  onChange={(e) => setPackagingRupees(e.target.value)}
                />
              </div>
              <div className="mt-4">
                <Button type="submit" variant="secondary" size="sm">
                  Save cost actuals
                </Button>
              </div>
            </form>
          ) : null}
        </div>

        <div className="space-y-6 lg:col-span-4">
          <div className="border border-mist bg-paper p-5">
            <h2 className="mb-2 font-medium text-ink">
              Customer &amp; address
            </h2>
            <p className="font-medium text-ink">
              {order.shippingAddress.fullName}
            </p>
            <p className="mt-1 text-graphite">
              {order.shippingAddress.line1}, {order.shippingAddress.city}, State{" "}
              {order.shippingAddress.stateCode} —{" "}
              {order.shippingAddress.pincode}
            </p>
            <p className="mt-1 text-pewter">{order.shippingAddress.phone}</p>
            {order.customer_email ? (
              <p className="text-pewter">{order.customer_email}</p>
            ) : null}
          </div>

          <div className="border border-mist bg-paper p-5">
            <h2 className="mb-2 font-medium text-ink">Shipments</h2>
            {shipments.length === 0 ? (
              <p className="text-pewter">Not shipped yet.</p>
            ) : (
              shipments.map((s, i) => (
                <div key={i} className="text-[13px]">
                  <p className="font-medium text-ink">{s.courier}</p>
                  <p className="text-pewter">AWB: {s.awb}</p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 border border-mist bg-paper p-5">
            <h2 className="font-medium text-ink">Internal notes</h2>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-control border border-mist p-2.5 text-[13px] focus:border-ink focus:outline-none"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleSaveNotes()}
            >
              Save note
            </Button>
          </div>
        </div>
      </div>

      <Modal
        open={shipOpen}
        onOpenChange={setShipOpen}
        title="Dispatch shipment"
      >
        <form onSubmit={handleAddShipment} className="space-y-4">
          <Input
            label="Courier"
            value={courier}
            onChange={(e) => setCourier(e.target.value)}
            required
          />
          <Input
            label="AWB / tracking number"
            value={awb}
            onChange={(e) => setAwb(e.target.value)}
            required
          />
          <Input
            label="Tracking URL (optional)"
            value={trackingUrl}
            onChange={(e) => setTrackingUrl(e.target.value)}
          />
          <Input
            label="Actual courier charge (₹)"
            value={courierCostRupees}
            onChange={(e) => setCourierCostRupees(e.target.value)}
          />
          <Button type="submit" fullWidth>
            Confirm shipment
          </Button>
        </form>
      </Modal>
    </div>
  );
}
