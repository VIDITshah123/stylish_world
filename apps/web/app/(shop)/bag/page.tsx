"use client";

import * as React from "react";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { formatInr } from "@stylish-world/shared";
import { useShop } from "@/components/shop/bag-context";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function BagPage() {
  const { cart, updateQty, removeItem, applyCoupon, removeCoupon } = useShop();
  const [code, setCode] = React.useState("");
  const [couponErr, setCouponErr] = React.useState<string | null>(null);

  const items = cart?.items ?? [];
  const summary = cart?.summary;

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponErr(null);
    try {
      await applyCoupon(code.trim());
      setCode("");
    } catch (err) {
      setCouponErr(err instanceof Error ? err.message : "Unable to apply code");
    }
  };

  return (
    <div className="mx-auto max-w-container-wide px-4 py-10 md:px-12 md:py-14">
      <h1 className="font-display text-[34px] font-normal text-ink md:text-[48px]">
        Bag
      </h1>

      {items.length === 0 ? (
        <div className="mt-8 border border-mist px-6 py-16 text-center">
          <p className="text-[16px] text-graphite">
            Your bag is empty. Start with what&apos;s new.
          </p>
          <div className="mt-6">
            <Link href="/c/clothing">
              <Button>Explore new arrivals</Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-12">
          <div className="divide-y divide-mist border-t border-mist lg:col-span-8">
            {items.map((item) => (
              <div key={item.id} className="flex gap-4 py-5">
                <Link
                  href={`/p/${item.productSlug}`}
                  className="h-28 w-22 shrink-0 bg-fog"
                >
                  <img
                    src={item.imageUrl ?? "/api/v1/media/placeholder/clothing"}
                    alt={item.productName}
                    className="h-full w-full object-cover"
                  />
                </Link>
                <div className="flex flex-1 flex-col justify-between">
                  <div className="flex justify-between gap-4">
                    <div>
                      <Link
                        href={`/p/${item.productSlug}`}
                        className="text-[16px] font-medium text-ink hover:underline"
                      >
                        {item.productName}
                      </Link>
                      {item.variantTitle ? (
                        <p className="text-[14px] text-pewter">
                          {item.variantTitle}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeItem(item)}
                      aria-label={`Remove ${item.productName}`}
                      className="flex h-[44px] w-[44px] items-center justify-center text-pewter hover:text-brick"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex h-[44px] items-center rounded-control border border-mist">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() =>
                          item.qty <= 1
                            ? void removeItem(item)
                            : void updateQty(item.id, item.qty - 1)
                        }
                        className="flex h-full w-11 items-center justify-center hover:bg-fog"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-9 text-center tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={item.qty >= item.available}
                        onClick={() => void updateQty(item.id, item.qty + 1)}
                        className="flex h-full w-11 items-center justify-center hover:bg-fog disabled:text-stone"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="text-[16px] font-medium tabular-nums text-ink">
                      {formatInr(item.lineTotalPaise)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="border border-mist p-6 lg:col-span-4">
            <h2 className="text-[18px] font-medium text-ink">Order summary</h2>
            {cart?.couponError ? (
              <Banner tone="warning" className="mt-3">
                {cart.couponError}
              </Banner>
            ) : null}

            <div className="mt-4">
              {summary?.couponApplied ? (
                <div className="flex items-center justify-between rounded-control bg-sage-tint px-3 py-2 text-[14px] text-sage-deep">
                  <span>Code {summary.couponApplied} applied</span>
                  <button
                    type="button"
                    onClick={() => void removeCoupon()}
                    className="underline"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApply} className="flex items-end gap-2">
                  <div className="flex-1">
                    <Input
                      label="Promo code"
                      placeholder="WELCOME10"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      error={couponErr ?? undefined}
                    />
                  </div>
                  <Button type="submit" variant="secondary">
                    Apply
                  </Button>
                </form>
              )}
            </div>

            {summary ? (
              <div className="mt-6 space-y-2.5 border-t border-mist pt-4 text-[14px]">
                <div className="flex justify-between">
                  <span className="text-graphite">Subtotal</span>
                  <span className="tabular-nums">
                    {formatInr(summary.subtotalPaise)}
                  </span>
                </div>
                {summary.discountPaise > 0 ? (
                  <div className="flex justify-between text-sage-deep">
                    <span>Discount</span>
                    <span className="tabular-nums">
                      −{formatInr(summary.discountPaise)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between">
                  <span className="text-graphite">Shipping</span>
                  <span className="tabular-nums">
                    {summary.shippingPaise === 0
                      ? "Free"
                      : formatInr(summary.shippingPaise)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-mist pt-3 text-[16px] font-medium text-ink">
                  <span>Total (incl. GST)</span>
                  <span className="tabular-nums">
                    {formatInr(summary.totalPaise)}
                  </span>
                </div>
              </div>
            ) : null}

            <div className="mt-6 space-y-2">
              <Link href="/checkout" className="block w-full">
                <Button fullWidth>Checkout</Button>
              </Link>
              <Link
                href="/c/clothing"
                className="block py-2 text-center text-[14px] text-pewter underline"
              >
                Continue shopping
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
