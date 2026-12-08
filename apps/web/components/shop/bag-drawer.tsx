"use client";

import * as React from "react";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { formatInr } from "@stylish-world/shared";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useShop } from "./bag-context";

export function BagDrawer() {
  const {
    cart,
    bagOpen,
    setBagOpen,
    updateQty,
    removeItem,
    applyCoupon,
    removeCoupon,
    lastAddedItemId,
  } = useShop();
  const [couponOpen, setCouponOpen] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [couponErr, setCouponErr] = React.useState<string | null>(null);
  const [busyCoupon, setBusyCoupon] = React.useState(false);

  const items = cart?.items ?? [];
  const summary = cart?.summary;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setCouponErr(null);
    setBusyCoupon(true);
    try {
      await applyCoupon(code.trim());
      setCode("");
    } catch (err) {
      setCouponErr(err instanceof Error ? err.message : "Unable to apply code");
    } finally {
      setBusyCoupon(false);
    }
  };

  return (
    <Drawer
      open={bagOpen}
      onOpenChange={setBagOpen}
      title={`Bag (${items.reduce((s, i) => s + i.qty, 0)})`}
      side="bottom"
    >
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 text-center">
          <img
            src="/brand/sw-monogram.svg"
            alt=""
            className="mb-4 h-12 w-auto opacity-20"
            aria-hidden="true"
          />
          <p className="font-text text-[16px] text-graphite">
            Your bag is empty. Start with what&apos;s new.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/c/clothing"
              onClick={() => setBagOpen(false)}
              className="rounded-control border border-ink px-4 py-2.5 text-[14px] font-medium tracking-[0.04em] text-ink hover:bg-fog"
            >
              Clothing
            </Link>
            <Link
              href="/c/shoes"
              onClick={() => setBagOpen(false)}
              className="rounded-control border border-ink px-4 py-2.5 text-[14px] font-medium tracking-[0.04em] text-ink hover:bg-fog"
            >
              Shoes
            </Link>
            <Link
              href="/c/watches"
              onClick={() => setBagOpen(false)}
              className="rounded-control border border-ink px-4 py-2.5 text-[14px] font-medium tracking-[0.04em] text-ink hover:bg-fog"
            >
              Watches
            </Link>
            <Link
              href="/c/perfumes"
              onClick={() => setBagOpen(false)}
              className="rounded-control border border-ink px-4 py-2.5 text-[14px] font-medium tracking-[0.04em] text-ink hover:bg-fog"
            >
              Perfumes
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {cart?.couponError ? (
            <Banner tone="warning">{cart.couponError}</Banner>
          ) : null}

          <ul className="divide-y divide-mist">
            {items.map((item) => {
              const isJustAdded = lastAddedItemId === item.id;
              return (
                <li
                  key={item.id}
                  className={`flex gap-3.5 py-4 transition-colors duration-state ${
                    isJustAdded ? "bg-sage-tint/60" : ""
                  }`}
                >
                  <Link
                    href={`/p/${item.productSlug}`}
                    onClick={() => setBagOpen(false)}
                    className="h-[90px] w-[72px] shrink-0 bg-fog"
                  >
                    <img
                      src={
                        item.imageUrl ?? "/api/v1/media/placeholder/clothing"
                      }
                      alt={item.productName}
                      className="h-full w-full object-cover"
                    />
                  </Link>
                  <div className="flex flex-1 flex-col justify-between gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/p/${item.productSlug}`}
                          onClick={() => setBagOpen(false)}
                          className="text-[15px] font-medium text-ink hover:underline"
                        >
                          {item.productName}
                        </Link>
                        {item.variantTitle ? (
                          <p className="text-[13px] text-pewter">
                            {item.variantTitle}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => void removeItem(item)}
                        aria-label={`Remove ${item.productName}`}
                        className="flex h-[44px] w-[44px] -mr-2 -mt-2 items-center justify-center text-pewter hover:text-brick"
                      >
                        <Trash2 className="h-4 w-4 stroke-[1.5]" />
                      </button>
                    </div>

                    {item.isUnavailable ? (
                      <Banner
                        tone="error"
                        action={
                          <button
                            type="button"
                            onClick={() => void removeItem(item)}
                            className="underline"
                          >
                            Remove
                          </button>
                        }
                      >
                        Sold out in this option.
                      </Banner>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex h-[40px] items-center rounded-control border border-mist">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() =>
                              item.qty <= 1
                                ? void removeItem(item)
                                : void updateQty(item.id, item.qty - 1)
                            }
                            className="flex h-full w-10 items-center justify-center text-ink hover:bg-fog"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center text-[14px] tabular-nums text-ink">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            disabled={
                              item.qty >= item.available || item.qty >= 20
                            }
                            onClick={() =>
                              void updateQty(item.id, item.qty + 1)
                            }
                            className="flex h-full w-10 items-center justify-center text-ink hover:bg-fog disabled:text-stone"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="text-[15px] font-medium tabular-nums text-ink">
                          {formatInr(item.lineTotalPaise)}
                        </span>
                      </div>
                    )}
                    {item.exceedsStock ? (
                      <p className="text-[12px] text-ochre">
                        Only {item.available} available
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Coupon section */}
          <div className="border-t border-mist pt-4">
            {summary?.couponApplied ? (
              <div className="flex items-center justify-between rounded-control bg-sage-tint px-3 py-2 text-[14px] text-sage-deep">
                <span>
                  Code <strong>{summary.couponApplied}</strong> applied
                </span>
                <button
                  type="button"
                  onClick={() => void removeCoupon()}
                  className="text-[13px] underline"
                >
                  Remove
                </button>
              </div>
            ) : !couponOpen ? (
              <button
                type="button"
                onClick={() => setCouponOpen(true)}
                className="text-[14px] text-ink underline underline-offset-4"
              >
                Have a code?
              </button>
            ) : (
              <form
                onSubmit={handleApplyCoupon}
                className="flex items-end gap-2"
              >
                <div className="flex-1">
                  <Input
                    label="Promo code"
                    placeholder="WELCOME10"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    error={couponErr ?? undefined}
                  />
                </div>
                <Button type="submit" variant="secondary" loading={busyCoupon}>
                  Apply
                </Button>
              </form>
            )}
          </div>

          {/* Totals */}
          {summary ? (
            <div className="space-y-2 border-t border-mist pt-4 text-[14px]">
              <div className="flex justify-between text-graphite">
                <span>Subtotal</span>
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
              <div className="flex justify-between text-graphite">
                <span>Estimated shipping</span>
                <span className="tabular-nums">
                  {summary.shippingPaise === 0
                    ? "Free"
                    : formatInr(summary.shippingPaise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-mist pt-3 text-[16px] font-medium text-ink">
                <span>Total (incl. taxes)</span>
                <span className="tabular-nums">
                  {formatInr(summary.totalPaise)}
                </span>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-2 pt-2">
            <Link
              href="/checkout"
              onClick={() => setBagOpen(false)}
              className="w-full"
            >
              <Button fullWidth>Checkout</Button>
            </Link>
            <Link
              href="/bag"
              onClick={() => setBagOpen(false)}
              className="py-2 text-center text-[14px] text-pewter underline underline-offset-4 hover:text-ink"
            >
              View full bag
            </Link>
          </div>
        </div>
      )}
    </Drawer>
  );
}
