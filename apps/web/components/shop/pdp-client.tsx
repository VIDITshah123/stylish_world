"use client";

import * as React from "react";
import Link from "next/link";
import { Heart, MapPin, Star } from "lucide-react";
import { formatInr } from "@stylish-world/shared";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { useShop } from "./bag-context";
import { ProductCard, type ProductCardData } from "./product-card";

export interface PdpData {
  product: {
    id: string;
    name: string;
    slug: string;
    shortDescription: string | null;
    description: string | null;
    categorySlug: string;
    categoryName: string;
    family: "clothing" | "shoes" | "watches" | "perfumes" | "other";
    brandName: string | null;
    attributes: Record<string, unknown>;
    optionNames: string[];
    shippingClass: string;
    returnable: boolean;
    returnWindowDays: number | null;
    countryOfOrigin: string | null;
    warrantyMonths: number | null;
  };
  variants: Array<{
    id: string;
    sku: string;
    optionValues: Record<string, string>;
    mrp_paise: number;
    price_paise: number;
    low_stock_threshold: number;
    available: number;
  }>;
  images: Array<{ id: string; url: string; alt: string | null }>;
  sizeChart: {
    slug: string;
    name: string;
    headers: string[];
    rows: string[][];
    how_to_measure: string | null;
  } | null;
  related: ProductCardData[];
  reviews: {
    count: number;
    avgRating: number | null;
    items: Array<{
      id: string;
      rating: number;
      title: string | null;
      body: string | null;
      author_name: string | null;
      created_at: string;
    }>;
  };
}

export function PdpClient({ data }: { data: PdpData }) {
  const { addToBag, user } = useShop();
  const { showToast } = useToast();
  const { product, variants, images, sizeChart, related, reviews } = data;

  const [activeImageIdx, setActiveImageIdx] = React.useState(0);
  const [zoomOpen, setZoomOpen] = React.useState(false);
  const [selectedOptions, setSelectedOptions] = React.useState<
    Record<string, string>
  >(() => {
    // Auto-select if only 1 variant or single option value per axis
    const init: Record<string, string> = {};
    for (const opt of product.optionNames) {
      const vals = Array.from(
        new Set(variants.map((v) => v.optionValues[opt]).filter(Boolean)),
      );
      if (vals.length === 1 && vals[0]) init[opt] = vals[0];
    }
    return init;
  });
  const [missingPrompt, setMissingPrompt] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [shoeSystem, setShoeSystem] = React.useState<"UK" | "EU" | "US">("UK");
  const [pincode, setPincode] = React.useState("");
  const [pinResult, setPinResult] = React.useState<{
    serviceable: boolean;
    city: string | null;
    codAllowed: boolean;
    restrictedAllowed: boolean;
    etaMinDays: number | null;
    etaMaxDays: number | null;
  } | null>(null);
  const [checkingPin, setCheckingPin] = React.useState(false);
  const [savedWishlist, setSavedWishlist] = React.useState(false);

  const selectedVariant = React.useMemo(() => {
    if (variants.length === 1) return variants[0] ?? null;
    if (product.optionNames.some((o) => !selectedOptions[o])) return null;
    return (
      variants.find((v) =>
        product.optionNames.every(
          (o) => v.optionValues[o] === selectedOptions[o],
        ),
      ) ?? null
    );
  }, [product.optionNames, selectedOptions, variants]);

  const displayVariant = selectedVariant ?? variants[0];
  const pricePaise = displayVariant?.price_paise ?? 0;
  const mrpPaise = displayVariant?.mrp_paise ?? 0;
  const hasDiscount = mrpPaise > pricePaise && mrpPaise > 0;
  const savePct = hasDiscount
    ? Math.round(((mrpPaise - pricePaise) / mrpPaise) * 100)
    : 0;

  const handleSelectOption = (name: string, val: string) => {
    setMissingPrompt(null);
    setSelectedOptions((prev) => ({ ...prev, [name]: val }));
  };

  const handleAddToBag = async () => {
    const missing = product.optionNames.find((o) => !selectedOptions[o]);
    if (missing) {
      setMissingPrompt(`Choose a ${missing.toLowerCase()} to continue.`);
      return;
    }
    if (!selectedVariant) {
      setMissingPrompt(
        "This combination is unavailable. Choose another option.",
      );
      return;
    }
    if (selectedVariant.available <= 0) {
      setMissingPrompt("Sold out in this option. Try another size or colour.");
      return;
    }
    setAdding(true);
    try {
      await addToBag(selectedVariant.id, 1);
    } finally {
      setAdding(false);
    }
  };

  const handlePinCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pincode.trim())) return;
    setCheckingPin(true);
    try {
      const res = await apiFetch<NonNullable<typeof pinResult>>(
        `/api/v1/catalog/serviceability/${pincode.trim()}`,
      );
      setPinResult(res);
    } finally {
      setCheckingPin(false);
    }
  };

  const handleWishlist = async () => {
    if (!user) {
      showToast({
        message: "Sign in with Google to save items to your wishlist.",
      });
      return;
    }
    if (savedWishlist) {
      await apiFetch(`/api/v1/me/wishlist/${product.id}`, { method: "DELETE" });
      setSavedWishlist(false);
      showToast({ message: "Removed from wishlist" });
    } else {
      await apiFetch(`/api/v1/me/wishlist/${product.id}`, { method: "PUT" });
      setSavedWishlist(true);
      showToast({ message: "Saved to wishlist" });
    }
  };

  const currentImg = images[activeImageIdx] ?? images[0];

  const formatSizeDisplay = (optName: string, rawVal: string) => {
    if (product.family === "shoes" && optName === "Size") {
      const n = Number(rawVal);
      if (Number.isFinite(n)) {
        if (shoeSystem === "EU") return `${n + 34}`;
        if (shoeSystem === "US") return `${n + 1}`;
        return `UK ${n}`;
      }
    }
    return rawVal;
  };

  return (
    <div className="mx-auto max-w-container-wide px-4 pb-24 pt-6 md:px-12 md:pb-16">
      <nav aria-label="Breadcrumb" className="mb-6 text-[13px] text-pewter">
        <Link href="/" className="hover:underline">
          Home
        </Link>{" "}
        /{" "}
        <Link href={`/c/${product.categorySlug}`} className="hover:underline">
          {product.categoryName}
        </Link>{" "}
        / <span className="text-ink">{product.name}</span>
      </nav>

      <div className="grid gap-10 md:grid-cols-12 md:gap-12">
        {/* Gallery */}
        <div className="flex flex-col-reverse gap-3 md:col-span-7 md:flex-row md:gap-4">
          {images.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto md:w-[76px] md:flex-col">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImageIdx(i)}
                  className={`aspect-[4/5] w-16 shrink-0 overflow-hidden bg-fog md:w-full ${
                    activeImageIdx === i
                      ? "border border-ink"
                      : "border border-mist"
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.alt ?? `${product.name} thumbnail ${i + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            aria-label="Zoom product image"
            className="aspect-[4/5] w-full flex-1 cursor-zoom-in overflow-hidden bg-fog"
          >
            <img
              src={currentImg?.url ?? "/api/v1/media/placeholder/clothing"}
              alt={currentImg?.alt ?? product.name}
              className="h-full w-full object-cover"
            />
          </button>
        </div>

        {/* Sticky Info Column */}
        <div className="md:col-span-5">
          <div className="md:sticky md:top-24">
            {product.brandName ? (
              <p className="text-[14px] text-pewter">{product.brandName}</p>
            ) : null}
            <h1 className="mt-1 font-display text-[28px] leading-[34px] font-medium text-ink md:text-[32px] md:leading-[38px]">
              {product.name}
            </h1>

            {reviews.count > 0 && reviews.avgRating ? (
              <a
                href="#reviews"
                className="mt-2 inline-flex items-center gap-1.5 text-[14px] text-graphite hover:underline"
              >
                <Star className="h-4 w-4 fill-ink text-ink" />
                <span className="tabular-nums">{reviews.avgRating}</span>
                <span className="text-pewter">({reviews.count})</span>
              </a>
            ) : null}

            <div className="mt-4 flex flex-wrap items-baseline gap-2.5 tabular-nums">
              <span className="text-[20px] font-medium text-ink">
                {formatInr(pricePaise)}
              </span>
              {hasDiscount ? (
                <>
                  <span className="text-[15px] text-pewter line-through">
                    {formatInr(mrpPaise)}
                  </span>
                  <span className="text-[13px] font-medium text-sage-deep">
                    Save {savePct}%
                  </span>
                </>
              ) : null}
            </div>
            <p className="mt-1 text-[13px] text-pewter">
              Inclusive of all taxes
            </p>

            {product.shortDescription ? (
              <p className="mt-4 text-[15px] leading-[24px] text-graphite">
                {product.shortDescription}
              </p>
            ) : null}

            <div className="my-6 h-[1px] bg-mist" />

            {/* Variant Selectors */}
            <div className="space-y-5">
              {product.optionNames.map((optName) => {
                const uniqueValues = Array.from(
                  new Set(
                    variants
                      .map((v) => v.optionValues[optName])
                      .filter(Boolean) as string[],
                  ),
                );
                return (
                  <div key={optName}>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[14px] font-medium tracking-[0.04em] text-ink">
                        {optName}
                        {selectedOptions[optName]
                          ? `: ${selectedOptions[optName]}`
                          : ""}
                      </span>

                      {product.family === "shoes" && optName === "Size" ? (
                        <div className="inline-flex gap-1 text-[12px]">
                          {(["UK", "EU", "US"] as const).map((sys) => (
                            <button
                              key={sys}
                              type="button"
                              onClick={() => setShoeSystem(sys)}
                              className={`rounded-control px-2 py-0.5 ${
                                shoeSystem === sys
                                  ? "bg-ink text-paper"
                                  : "bg-fog text-pewter"
                              }`}
                            >
                              {sys}
                            </button>
                          ))}
                        </div>
                      ) : sizeChart && optName === "Size" ? (
                        <Link
                          href={`/size-guide/${sizeChart.slug}`}
                          className="text-[13px] text-pewter underline underline-offset-4 hover:text-ink"
                        >
                          Size guide
                        </Link>
                      ) : null}
                    </div>

                    <div
                      role="radiogroup"
                      aria-label={optName}
                      className="flex flex-wrap gap-2"
                    >
                      {uniqueValues.map((val) => {
                        const isSelected = selectedOptions[optName] === val;
                        const matching = variants.filter(
                          (v) => v.optionValues[optName] === val,
                        );
                        const hasStock = matching.some((v) => v.available > 0);

                        return (
                          <button
                            key={val}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            aria-label={`${optName} ${val}${!hasStock ? ", unavailable" : ""}`}
                            onClick={() => handleSelectOption(optName, val)}
                            className={`relative min-h-[48px] min-w-[48px] rounded-control border px-3.5 text-[14px] font-medium transition-colors duration-micro ${
                              isSelected
                                ? "border-ink bg-ink text-paper"
                                : hasStock
                                  ? "border-mist bg-paper text-ink hover:border-ink"
                                  : "border-mist bg-paper text-pewter line-through"
                            }`}
                          >
                            {formatSizeDisplay(optName, val)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Honest stock indicator */}
              {selectedVariant ? (
                <p className="text-[14px]">
                  {selectedVariant.available <= 0 ? (
                    <span className="text-pewter">
                      Sold out in this option. Try another size or colour.
                    </span>
                  ) : selectedVariant.available <=
                    selectedVariant.low_stock_threshold ? (
                    <span className="inline-flex items-center gap-2 text-ochre">
                      <span
                        className="h-2 w-2 rounded-full bg-ochre"
                        aria-hidden="true"
                      />
                      Only {selectedVariant.available} left
                    </span>
                  ) : (
                    <span className="text-sage-deep">
                      In stock — ready to ship
                    </span>
                  )}
                </p>
              ) : null}

              {missingPrompt ? (
                <Banner tone="warning">{missingPrompt}</Banner>
              ) : null}

              <div className="flex gap-3 pt-1">
                <Button
                  fullWidth
                  loading={adding}
                  onClick={() => void handleAddToBag()}
                >
                  Add to bag
                </Button>
                <Button
                  variant="secondary"
                  aria-label="Save to wishlist"
                  onClick={() => void handleWishlist()}
                  className="px-4"
                >
                  <Heart
                    className={`h-5 w-5 stroke-[1.5] ${savedWishlist ? "fill-ink text-ink" : ""}`}
                  />
                </Button>
              </div>
            </div>

            {/* PIN code delivery check */}
            <form
              onSubmit={handlePinCheck}
              className="mt-6 border-t border-mist pt-5"
            >
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Delivery check"
                    placeholder="Enter 6-digit PIN code"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="secondary" loading={checkingPin}>
                  Check
                </Button>
              </div>
              {pinResult ? (
                <p className="mt-2 flex items-start gap-1.5 text-[13px] text-graphite">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-pewter" />
                  {!pinResult.serviceable ? (
                    <span className="text-brick">
                      We can&apos;t deliver to this PIN code yet.
                    </span>
                  ) : product.shippingClass === "restricted" &&
                    !pinResult.restrictedAllowed ? (
                    <span className="text-ochre">
                      Perfumes cannot be shipped to {pinResult.city ?? pincode}{" "}
                      due to courier rules.
                    </span>
                  ) : (
                    <span>
                      Delivers to {pinResult.city ?? pincode} in{" "}
                      {pinResult.etaMinDays}–{pinResult.etaMaxDays} days ·{" "}
                      {pinResult.codAllowed ? "COD available" : "Prepaid only"}
                    </span>
                  )}
                </p>
              ) : null}
            </form>

            {/* Category-specific accordions (UI_UX §6.3) */}
            <Accordion type="multiple" className="mt-6 border-t border-mist">
              <AccordionItem value="details">
                <AccordionTrigger>
                  Details &amp; specifications
                </AccordionTrigger>
                <AccordionContent>
                  {product.description ? (
                    <div
                      className="mb-4 space-y-2"
                      dangerouslySetInnerHTML={{ __html: product.description }}
                    />
                  ) : null}
                  {product.family === "perfumes" ? (
                    <dl className="space-y-2 text-[14px]">
                      {product.attributes.concentration ? (
                        <div>
                          <dt className="font-medium text-ink">
                            Concentration
                          </dt>
                          <dd className="text-graphite">
                            {String(product.attributes.concentration)}
                          </dd>
                        </div>
                      ) : null}
                      {Array.isArray(product.attributes.topNotes) ? (
                        <div>
                          <dt className="font-medium text-ink">Top notes</dt>
                          <dd className="text-graphite">
                            {(product.attributes.topNotes as string[]).join(
                              ", ",
                            )}
                          </dd>
                        </div>
                      ) : null}
                      {Array.isArray(product.attributes.heartNotes) ? (
                        <div>
                          <dt className="font-medium text-ink">Heart notes</dt>
                          <dd className="text-graphite">
                            {(product.attributes.heartNotes as string[]).join(
                              ", ",
                            )}
                          </dd>
                        </div>
                      ) : null}
                      {Array.isArray(product.attributes.baseNotes) ? (
                        <div>
                          <dt className="font-medium text-ink">Base notes</dt>
                          <dd className="text-graphite">
                            {(product.attributes.baseNotes as string[]).join(
                              ", ",
                            )}
                          </dd>
                        </div>
                      ) : null}
                      {product.attributes.longevity ? (
                        <div>
                          <dt className="font-medium text-ink">Longevity</dt>
                          <dd className="text-graphite">
                            {String(product.attributes.longevity)}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : (
                    <dl className="grid grid-cols-2 gap-y-2 text-[14px]">
                      {Object.entries(product.attributes).map(([k, v]) => (
                        <React.Fragment key={k}>
                          <dt className="capitalize text-pewter">
                            {k.replace(/([A-Z])/g, " $1")}
                          </dt>
                          <dd className="text-ink">{String(v)}</dd>
                        </React.Fragment>
                      ))}
                      {product.countryOfOrigin ? (
                        <>
                          <dt className="text-pewter">Country of origin</dt>
                          <dd className="text-ink">
                            {product.countryOfOrigin}
                          </dd>
                        </>
                      ) : null}
                      {product.warrantyMonths ? (
                        <>
                          <dt className="text-pewter">Warranty</dt>
                          <dd className="text-ink">
                            {product.warrantyMonths} months
                          </dd>
                        </>
                      ) : null}
                    </dl>
                  )}
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="returns">
                <AccordionTrigger>Delivery &amp; returns</AccordionTrigger>
                <AccordionContent>
                  <p className="text-[14px]">
                    {product.family === "perfumes"
                      ? "Perfumes are returnable within 7 days only if the outer factory seal remains unopened."
                      : product.returnable
                        ? `Eligible for ${product.returnWindowDays ?? 7}-day returns and exchanges in unused condition with original tags.`
                        : "This item is non-returnable."}
                  </p>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>
      </div>

      {/* Reviews (P1) */}
      {reviews.items.length > 0 ? (
        <section id="reviews" className="mt-16 border-t border-mist pt-10">
          <h2 className="font-display text-[28px] font-normal text-ink">
            Customer reviews ({reviews.count})
          </h2>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {reviews.items.map((r) => (
              <div key={r.id} className="border-b border-mist pb-4">
                <div className="flex items-center justify-between text-[13px] text-pewter">
                  <span>{r.author_name ?? "Verified purchaser"}</span>
                  <span>{"★".repeat(r.rating)}</span>
                </div>
                {r.title ? (
                  <p className="mt-1 font-medium text-ink">{r.title}</p>
                ) : null}
                {r.body ? (
                  <p className="mt-1 text-[14px] text-graphite">{r.body}</p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Related products */}
      {related.length > 0 ? (
        <section className="mt-16 border-t border-mist pt-10">
          <h2 className="mb-6 font-display text-[28px] font-normal text-ink">
            You may also like
          </h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6">
            {related.map((p) => (
              <ProductCard
                key={p.id}
                product={{
                  ...p,
                  pricePaise:
                    (p as unknown as { price_paise?: number }).price_paise ??
                    p.pricePaise ??
                    0,
                  mrpPaise:
                    (p as unknown as { mrp_paise?: number }).mrp_paise ??
                    p.mrpPaise ??
                    0,
                }}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Mobile sticky Add to Bag bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-4 border-t border-mist bg-paper px-4 py-3 md:hidden">
        <div className="tabular-nums">
          <p className="text-[16px] font-medium text-ink">
            {formatInr(pricePaise)}
          </p>
          <p className="text-[12px] text-pewter">Incl. taxes</p>
        </div>
        <Button
          loading={adding}
          onClick={() => void handleAddToBag()}
          className="flex-1"
        >
          Add to bag
        </Button>
      </div>

      {/* Image Zoom Modal */}
      <Modal open={zoomOpen} onOpenChange={setZoomOpen} title={product.name}>
        <div className="aspect-[4/5] w-full bg-fog">
          <img
            src={currentImg?.url ?? "/api/v1/media/placeholder/clothing"}
            alt={currentImg?.alt ?? product.name}
            className="h-full w-full object-contain"
          />
        </div>
      </Modal>
    </div>
  );
}
