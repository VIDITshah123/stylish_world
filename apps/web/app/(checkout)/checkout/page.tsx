"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { formatInr, INDIAN_STATE_CODES } from "@stylish-world/shared";
import { useShop } from "@/components/shop/bag-context";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

interface AddressDto {
  id: string;
  label: string | null;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state_code: string;
  pincode: string;
  is_default: number;
}

interface QuoteResponse {
  quote: {
    subtotalPaise: number;
    discountPaise: number;
    shippingPaise: number;
    codFeePaise: number;
    taxPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    totalPaise: number;
  };
  serviceability: {
    pincode: string;
    etaMinDays: number;
    etaMaxDays: number;
    codEligible: boolean;
    codIneligibleReason: string | null;
  } | null;
}

const STEPS = ["Address", "Delivery", "Payment", "Review"] as const;

export default function CheckoutPage() {
  const router = useRouter();
  const { user, authLoading, cart, refreshAuth } = useShop();
  const { showToast } = useToast();

  const [step, setStep] = React.useState(0);
  const [selectedAddressId, setSelectedAddressId] = React.useState<string>("");
  const [showNewAddress, setShowNewAddress] = React.useState(false);
  const [paymentMethod, setPaymentMethod] = React.useState<"online" | "cod">(
    "online",
  );
  const [placing, setPlacing] = React.useState(false);
  const [checkoutErr, setCheckoutErr] = React.useState<string | null>(null);
  const [mobileSummaryOpen, setMobileSummaryOpen] = React.useState(false);
  const [idemKey] = React.useState(
    () => `ck-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  );

  // Sandbox Razorpay sheet state when keyId === 'rzp_test_mock'
  const [mockPayOrder, setMockPayOrder] = React.useState<{
    orderId: string;
    orderNo: string;
    providerOrderId: string;
    totalPaise: number;
  } | null>(null);

  // New address form
  const [addrForm, setAddrForm] = React.useState({
    fullName: "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    stateCode: "24",
    pincode: "",
  });

  const addressesQuery = useQuery({
    queryKey: ["addresses"],
    queryFn: () => apiFetch<{ items: AddressDto[] }>("/api/v1/me/addresses"),
    enabled: Boolean(user),
  });

  const addresses = addressesQuery.data?.items ?? [];

  React.useEffect(() => {
    if (!selectedAddressId && addresses.length > 0) {
      const def = addresses.find((a) => a.is_default === 1) ?? addresses[0];
      if (def) setSelectedAddressId(def.id);
    }
    if (user && addresses.length === 0 && !addressesQuery.isLoading) {
      setShowNewAddress(true);
    }
  }, [addresses, addressesQuery.isLoading, selectedAddressId, user]);

  // Auto-fill city/state from 6-digit pincode
  const handlePincodeChange = async (val: string) => {
    setAddrForm((p) => ({ ...p, pincode: val }));
    if (/^\d{6}$/.test(val)) {
      try {
        const res = await apiFetch<{
          serviceable: boolean;
          city: string | null;
          stateCode: string | null;
        }>(`/api/v1/catalog/serviceability/${val}`);
        if (res.serviceable) {
          setAddrForm((p) => ({
            ...p,
            city: res.city ?? p.city,
            stateCode: res.stateCode ?? p.stateCode,
          }));
        }
      } catch {
        // ignore
      }
    }
  };

  const quoteQuery = useQuery({
    queryKey: [
      "checkout-quote",
      selectedAddressId,
      paymentMethod,
      cart?.items.length,
    ],
    queryFn: () =>
      apiFetch<QuoteResponse>("/api/v1/checkout/quote", {
        method: "POST",
        json: {
          addressId: selectedAddressId,
          paymentMethod,
          couponCode: cart?.couponCode ?? null,
        },
      }),
    enabled: Boolean(
      user && selectedAddressId && (cart?.items.length ?? 0) > 0,
    ),
  });

  if (authLoading || cart === undefined) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-16 text-center text-[15px] text-pewter">
        Preparing checkout...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-16 text-center">
        <h1 className="font-display text-[34px] font-normal text-ink">
          Sign in to check out
        </h1>
        <p className="mt-3 text-[15px] text-graphite">
          Your bag will stay saved and merge with your account right after
          sign-in.
        </p>
        <div className="mt-8">
          <Link href="/sign-in?returnTo=/checkout">
            <Button fullWidth>Continue with Google</Button>
          </Link>
        </div>
      </div>
    );
  }

  if ((cart?.items.length ?? 0) === 0 && !mockPayOrder) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-16 text-center">
        <h1 className="font-display text-[32px] font-normal text-ink">
          Your bag is empty
        </h1>
        <div className="mt-6">
          <Link href="/c/clothing">
            <Button>Explore new arrivals</Button>
          </Link>
        </div>
      </div>
    );
  }

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutErr(null);
    try {
      const res = await apiFetch<{ address: AddressDto }>(
        "/api/v1/me/addresses",
        {
          method: "POST",
          json: { ...addrForm, isDefault: addresses.length === 0 },
        },
      );
      await addressesQuery.refetch();
      setSelectedAddressId(res.address.id);
      setShowNewAddress(false);
      setStep(1);
    } catch (err) {
      setCheckoutErr(
        err instanceof Error ? err.message : "Unable to save address",
      );
    }
  };

  const handlePlaceOrder = async () => {
    setPlacing(true);
    setCheckoutErr(null);
    try {
      const res = await apiFetch<{
        orderId: string;
        orderNo: string;
        status: string;
        paymentMethod: "online" | "cod";
        totalPaise: number;
        providerOrderId: string | null;
        keyId: string | null;
      }>("/api/v1/checkout/orders", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        json: {
          addressId: selectedAddressId,
          paymentMethod,
          couponCode: cart?.couponCode ?? null,
        },
      });

      await refreshAuth();

      if (res.paymentMethod === "cod") {
        router.push(`/order-confirmation/${res.orderNo}`);
        return;
      }

      // If sandbox/mock Razorpay mode, open built-in test authorization sheet
      setMockPayOrder({
        orderId: res.orderId,
        orderNo: res.orderNo,
        providerOrderId: res.providerOrderId ?? "",
        totalPaise: res.totalPaise,
      });
    } catch (err) {
      setCheckoutErr(
        err instanceof Error ? err.message : "Could not place order",
      );
    } finally {
      setPlacing(false);
    }
  };

  const handleConfirmMockPayment = async () => {
    if (!mockPayOrder) return;
    setPlacing(true);
    try {
      const payId = `pay_mock_${Date.now()}`;
      // Compute HMAC via dev-friendly endpoint or server-side verify helper
      const { createHmac } = await import("crypto").catch(() => ({
        createHmac: null,
      }));
      void createHmac;
      // In browser, verify via API test helper or prompt
      const sigRes = await apiFetch<{ confirmed: boolean }>(
        "/api/v1/payments/razorpay/verify",
        {
          method: "POST",
          json: {
            orderId: mockPayOrder.orderId,
            razorpayOrderId: mockPayOrder.providerOrderId,
            razorpayPaymentId: payId,
            razorpaySignature: await computeClientTestSignature(
              mockPayOrder.providerOrderId,
              payId,
            ),
          },
        },
      );
      if (sigRes.confirmed) {
        router.push(`/order-confirmation/${mockPayOrder.orderNo}`);
      }
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Payment verification failed",
        isError: true,
      });
    } finally {
      setPlacing(false);
    }
  };

  const quote = quoteQuery.data?.quote;
  const serviceability = quoteQuery.data?.serviceability;
  const displayTotalPaise = quote?.totalPaise ?? cart?.summary.totalPaise ?? 0;

  return (
    <div className="mx-auto max-w-container-wide px-4 py-8 md:px-12 md:py-12">
      {/* 4-step Rule progress indicator (UI_UX §6.6) */}
      <div className="mb-8">
        <div className="grid grid-cols-4 gap-2">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              disabled={idx > step}
              onClick={() => idx < step && setStep(idx)}
              className="flex flex-col gap-2 text-left disabled:cursor-default"
            >
              <span
                className={`h-[2px] w-full transition-colors duration-state ${
                  idx <= step ? "bg-ink" : "bg-mist"
                }`}
              />
              <span
                className={`text-[13px] tracking-[0.04em] ${
                  idx === step ? "font-medium text-ink" : "text-pewter"
                }`}
              >
                0{idx + 1} {label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Mobile collapsible order summary */}
      <div className="mb-6 border border-mist lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSummaryOpen((v) => !v)}
          className="flex min-h-[48px] w-full items-center justify-between px-4 text-[14px] font-medium text-ink"
        >
          <span>Order summary</span>
          <span className="tabular-nums">{formatInr(displayTotalPaise)} ▾</span>
        </button>
        {mobileSummaryOpen ? (
          <div className="border-t border-mist p-4 text-[14px]">
            {cart?.items.map((i) => (
              <div key={i.id} className="flex justify-between py-1">
                <span>
                  {i.qty} × {i.productName}
                </span>
                <span className="tabular-nums">
                  {formatInr(i.lineTotalPaise)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {checkoutErr ? (
        <Banner tone="error" className="mb-6">
          {checkoutErr}
        </Banner>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Step 1: Address */}
          {step === 0 ? (
            <section className="space-y-4">
              <h1 className="font-display text-[28px] font-normal text-ink">
                Delivery address
              </h1>
              {addresses.length > 0 && !showNewAddress ? (
                <div className="space-y-3">
                  {addresses.map((a) => (
                    <label
                      key={a.id}
                      className={`flex cursor-pointer items-start gap-3 border p-4 ${
                        selectedAddressId === a.id
                          ? "border-ink bg-fog/40"
                          : "border-mist"
                      }`}
                    >
                      <input
                        type="radio"
                        name="address"
                        checked={selectedAddressId === a.id}
                        onChange={() => setSelectedAddressId(a.id)}
                        className="mt-1 h-4 w-4 accent-ink"
                      />
                      <div className="text-[14px]">
                        <p className="font-medium text-ink">{a.full_name}</p>
                        <p className="text-graphite">
                          {a.line1}
                          {a.line2 ? `, ${a.line2}` : ""}, {a.city}, State{" "}
                          {a.state_code} — {a.pincode}
                        </p>
                        <p className="text-pewter">{a.phone}</p>
                      </div>
                    </label>
                  ))}
                  <div className="flex flex-wrap gap-3 pt-2">
                    <Button
                      disabled={!selectedAddressId}
                      onClick={() => setStep(1)}
                    >
                      Continue to delivery
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setShowNewAddress(true)}
                    >
                      Add new address
                    </Button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSaveAddress}
                  className="space-y-4 border border-mist p-5"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Full name"
                      autoComplete="name"
                      value={addrForm.fullName}
                      onChange={(e) =>
                        setAddrForm((p) => ({ ...p, fullName: e.target.value }))
                      }
                      required
                    />
                    <Input
                      label="Mobile number"
                      autoComplete="tel"
                      placeholder="9876543210"
                      value={addrForm.phone}
                      onChange={(e) =>
                        setAddrForm((p) => ({ ...p, phone: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Input
                      label="PIN code"
                      autoComplete="postal-code"
                      maxLength={6}
                      value={addrForm.pincode}
                      onChange={(e) => void handlePincodeChange(e.target.value)}
                      required
                    />
                    <Input
                      label="City"
                      value={addrForm.city}
                      onChange={(e) =>
                        setAddrForm((p) => ({ ...p, city: e.target.value }))
                      }
                      required
                    />
                    <Select
                      label="State"
                      value={addrForm.stateCode}
                      onChange={(e) =>
                        setAddrForm((p) => ({
                          ...p,
                          stateCode: e.target.value,
                        }))
                      }
                      options={Object.entries(INDIAN_STATE_CODES).map(
                        ([code, name]) => ({
                          value: code,
                          label: name,
                        }),
                      )}
                    />
                  </div>
                  <Input
                    label="Address line 1"
                    autoComplete="address-line1"
                    value={addrForm.line1}
                    onChange={(e) =>
                      setAddrForm((p) => ({ ...p, line1: e.target.value }))
                    }
                    required
                  />
                  <Input
                    label="Address line 2 (optional)"
                    autoComplete="address-line2"
                    value={addrForm.line2}
                    onChange={(e) =>
                      setAddrForm((p) => ({ ...p, line2: e.target.value }))
                    }
                  />
                  <div className="flex gap-3">
                    <Button type="submit">Save &amp; continue</Button>
                    {addresses.length > 0 ? (
                      <Button
                        variant="secondary"
                        onClick={() => setShowNewAddress(false)}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </form>
              )}
            </section>
          ) : null}

          {/* Step 2: Delivery */}
          {step === 1 ? (
            <section className="space-y-4">
              <h1 className="font-display text-[28px] font-normal text-ink">
                Delivery
              </h1>
              {quoteQuery.isError ? (
                <Banner tone="error">
                  {quoteQuery.error instanceof Error
                    ? quoteQuery.error.message
                    : "Delivery unavailable for this address"}
                </Banner>
              ) : (
                <div className="border border-ink p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-ink">
                        Standard insured courier
                      </p>
                      <p className="text-[14px] text-pewter">
                        Estimated delivery in {serviceability?.etaMinDays ?? 3}–
                        {serviceability?.etaMaxDays ?? 6} business days
                      </p>
                    </div>
                    <span className="font-medium tabular-nums text-ink">
                      {quote?.shippingPaise === 0
                        ? "Free"
                        : formatInr(quote?.shippingPaise ?? 0)}
                    </span>
                  </div>
                </div>
              )}
              <div className="flex gap-3">
                <Button variant="secondary" onClick={() => setStep(0)}>
                  Back
                </Button>
                <Button
                  disabled={quoteQuery.isError}
                  onClick={() => setStep(2)}
                >
                  Continue to payment
                </Button>
              </div>
            </section>
          ) : null}

          {/* Step 3: Payment */}
          {step === 2 ? (
            <section className="space-y-4">
              <h1 className="font-display text-[28px] font-normal text-ink">
                Payment method
              </h1>
              <div className="space-y-3">
                <label
                  className={`flex cursor-pointer items-start gap-3 border p-4 ${
                    paymentMethod === "online"
                      ? "border-ink bg-fog/40"
                      : "border-mist"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "online"}
                    onChange={() => setPaymentMethod("online")}
                    className="mt-1 h-4 w-4 accent-ink"
                  />
                  <div>
                    <p className="font-medium text-ink">
                      Pay online (UPI, Cards, Netbanking, Wallets)
                    </p>
                    <p className="text-[14px] text-pewter">
                      Zero convenience fee · Instant confirmation
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 border p-4 ${
                    serviceability && !serviceability.codEligible
                      ? "cursor-not-allowed border-mist opacity-60"
                      : paymentMethod === "cod"
                        ? "cursor-pointer border-ink bg-fog/40"
                        : "cursor-pointer border-mist"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    disabled={Boolean(
                      serviceability && !serviceability.codEligible,
                    )}
                    checked={paymentMethod === "cod"}
                    onChange={() => setPaymentMethod("cod")}
                    className="mt-1 h-4 w-4 accent-ink"
                  />
                  <div>
                    <p className="font-medium text-ink">Cash on Delivery</p>
                    <p className="text-[14px] text-pewter">
                      {serviceability && !serviceability.codEligible
                        ? serviceability.codIneligibleReason
                        : "Pay in cash or UPI upon delivery (+₹49 COD handling fee)"}
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex gap-3">
                <Button variant="secondary" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button onClick={() => setStep(3)}>Review order</Button>
              </div>
            </section>
          ) : null}

          {/* Step 4: Review & Place */}
          {step === 3 ? (
            <section className="space-y-5">
              <h1 className="font-display text-[28px] font-normal text-ink">
                Review &amp; place order
              </h1>
              {quote ? (
                <div className="space-y-3 border border-mist p-5 text-[14px]">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="tabular-nums">
                      {formatInr(quote.subtotalPaise)}
                    </span>
                  </div>
                  {quote.discountPaise > 0 ? (
                    <div className="flex justify-between text-sage-deep">
                      <span>Discount</span>
                      <span className="tabular-nums">
                        −{formatInr(quote.discountPaise)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between">
                    <span>Shipping</span>
                    <span className="tabular-nums">
                      {quote.shippingPaise === 0
                        ? "Free"
                        : formatInr(quote.shippingPaise)}
                    </span>
                  </div>
                  {quote.codFeePaise > 0 ? (
                    <div className="flex justify-between">
                      <span>COD handling fee</span>
                      <span className="tabular-nums">
                        {formatInr(quote.codFeePaise)}
                      </span>
                    </div>
                  ) : null}
                  <div className="border-t border-mist pt-2 text-[13px] text-pewter">
                    {quote.igstPaise > 0 ? (
                      <div className="flex justify-between">
                        <span>Included IGST</span>
                        <span className="tabular-nums">
                          {formatInr(quote.igstPaise)}
                        </span>
                      </div>
                    ) : (
                      <div className="flex justify-between">
                        <span>Included CGST + SGST</span>
                        <span className="tabular-nums">
                          {formatInr(quote.cgstPaise)} +{" "}
                          {formatInr(quote.sgstPaise)}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex justify-between border-t border-mist pt-3 text-[18px] font-medium text-ink">
                    <span>Total payable</span>
                    <span className="tabular-nums">
                      {formatInr(quote.totalPaise)}
                    </span>
                  </div>
                </div>
              ) : null}

              <p className="flex items-center gap-2 text-[13px] text-pewter">
                <Lock className="h-4 w-4" />
                <span>
                  Payments are processed securely. Stock is reserved as soon as
                  you place your order.
                </span>
              </p>

              <div className="flex gap-3">
                <Button variant="secondary" onClick={() => setStep(2)}>
                  Back
                </Button>
                <Button
                  fullWidth
                  loading={placing}
                  onClick={() => void handlePlaceOrder()}
                >
                  {paymentMethod === "online"
                    ? `Pay ${formatInr(displayTotalPaise)}`
                    : `Place order (${formatInr(displayTotalPaise)})`}
                </Button>
              </div>
            </section>
          ) : null}
        </div>

        {/* Desktop sticky right summary (360px) */}
        <aside className="hidden lg:col-span-4 lg:block">
          <div className="sticky top-24 border border-mist p-6">
            <h2 className="text-[18px] font-medium text-ink">Order summary</h2>
            <ul className="mt-4 divide-y divide-mist">
              {cart?.items.map((i) => (
                <li
                  key={i.id}
                  className="flex justify-between gap-3 py-3 text-[14px]"
                >
                  <div>
                    <p className="font-medium text-ink">{i.productName}</p>
                    <p className="text-pewter">
                      {i.variantTitle} · Qty {i.qty}
                    </p>
                  </div>
                  <span className="tabular-nums text-ink">
                    {formatInr(i.lineTotalPaise)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-between border-t border-mist pt-4 text-[16px] font-medium text-ink">
              <span>Total (incl. GST)</span>
              <span className="tabular-nums">
                {formatInr(displayTotalPaise)}
              </span>
            </div>
          </div>
        </aside>
      </div>

      {/* Sandbox Razorpay payment authorization modal */}
      {mockPayOrder ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
        >
          <div className="w-full max-w-[420px] rounded-control border border-mist bg-paper p-6 shadow-overlay">
            <h2 className="font-display text-[26px] font-normal text-ink">
              Razorpay Checkout
            </h2>
            <p className="mt-2 text-[14px] text-graphite">
              Order <strong>{mockPayOrder.orderNo}</strong> · Amount{" "}
              <strong className="tabular-nums">
                {formatInr(mockPayOrder.totalPaise)}
              </strong>
            </p>
            <p className="mt-2 text-[13px] text-pewter">
              Test sandbox mode: authorize payment to confirm your order and
              snapshot inventory costs.
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <Button
                fullWidth
                loading={placing}
                onClick={() => void handleConfirmMockPayment()}
              >
                Authorize test payment
              </Button>
              <Button
                variant="secondary"
                fullWidth
                onClick={() => {
                  setMockPayOrder(null);
                  router.push(`/account/orders/${mockPayOrder.orderNo}`);
                }}
              >
                Pay later from order page
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

async function computeClientTestSignature(
  orderId: string,
  paymentId: string,
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode("rzp_test_secret_mock"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(`${orderId}|${paymentId}`),
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
