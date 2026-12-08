"use client";

import * as React from "react";
import Link from "next/link";
import { formatInr } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";

export interface ProductCardData {
  id: string;
  name: string;
  slug: string;
  pricePaise: number;
  mrpPaise: number;
  totalAvailable?: number;
  isLowStock?: boolean;
  tags?: string[];
  colours?: string[];
  images?: Array<{ url: string; alt: string | null }>;
  image_url?: string | null;
  quickSizes?: Array<{ variantId: string; size: string; available: number }>;
}

const COLOUR_SWATCH_MAP: Record<string, string> = {
  Black: "#111111",
  Ivory: "#F2EFE9",
  Charcoal: "#3A3A3A",
  Espresso: "#4A3228",
  White: "#FFFFFF",
  Sage: "#A9B8AC",
  Navy: "#233142",
};

export function ProductCard({
  product,
  onQuickAdd,
  priority = false,
}: {
  product: ProductCardData;
  onQuickAdd?: (variantId: string) => void;
  priority?: boolean;
}) {
  const primaryImg =
    product.images?.[0]?.url ??
    product.image_url ??
    "/api/v1/media/placeholder/clothing";
  const secondaryImg = product.images?.[1]?.url ?? null;
  const hasDiscount =
    product.mrpPaise > product.pricePaise && product.mrpPaise > 0;
  const savePct = hasDiscount
    ? Math.round(
        ((product.mrpPaise - product.pricePaise) / product.mrpPaise) * 100,
      )
    : 0;

  let topBadge: { label: string; tone: "sage" | "ochre" | "neutral" } | null =
    null;
  if (product.totalAvailable === 0) {
    topBadge = { label: "Sold out", tone: "neutral" };
  } else if (product.isLowStock) {
    topBadge = { label: "Low stock", tone: "ochre" };
  } else if (product.tags?.includes("new")) {
    topBadge = { label: "New", tone: "sage" };
  }

  const colours = product.colours ?? [];
  const visibleColours = colours.slice(0, 4);
  const extraColours = Math.max(0, colours.length - 4);

  return (
    <article className="group flex flex-col border border-mist bg-fog p-2.5 transition-colors duration-state ease-standard hover:border-sage-deep/50 md:p-3">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-none border border-mist/60 bg-paper">
        <Link
          href={`/p/${product.slug}`}
          className="block h-full w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
        >
          <img
            src={primaryImg}
            alt={product.images?.[0]?.alt ?? product.name}
            loading={priority ? "eager" : "lazy"}
            className={`h-full w-full object-cover transition-opacity duration-state ease-standard ${
              secondaryImg ? "group-hover:opacity-0" : ""
            }`}
          />
          {secondaryImg ? (
            <img
              src={secondaryImg}
              alt={product.images?.[1]?.alt ?? `${product.name} alternate view`}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-state ease-standard group-hover:opacity-100"
            />
          ) : null}
        </Link>

        {topBadge ? (
          <div className="pointer-events-none absolute left-2.5 top-2.5">
            <Badge tone={topBadge.tone}>{topBadge.label}</Badge>
          </div>
        ) : null}

        {onQuickAdd && product.quickSizes && product.quickSizes.length > 0 ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-2 bg-paper/95 px-2.5 py-2 opacity-0 transition-all duration-state ease-standard group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 lg:block">
            <p className="mb-1.5 text-[11px] tracking-[0.04em] text-pewter">
              Quick add
            </p>
            <div className="flex flex-wrap gap-1.5">
              {product.quickSizes.slice(0, 5).map((sz) => (
                <button
                  key={sz.variantId}
                  type="button"
                  disabled={sz.available <= 0}
                  onClick={() => onQuickAdd(sz.variantId)}
                  className="min-h-[32px] min-w-[32px] rounded-control border border-mist px-2 text-[12px] text-ink hover:border-ink disabled:cursor-not-allowed disabled:text-pewter disabled:line-through"
                >
                  {sz.size}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex flex-col gap-1 px-0.5 pb-1">
        <Link
          href={`/p/${product.slug}`}
          className="line-clamp-2 font-text text-[16px] font-medium leading-[22px] text-ink hover:text-sage-deep hover:underline hover:underline-offset-4"
        >
          {product.name}
        </Link>

        <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
          <span className="text-[15px] font-medium text-graphite">
            {formatInr(product.pricePaise)}
          </span>
          {hasDiscount ? (
            <>
              <span className="text-[13px] text-pewter line-through">
                {formatInr(product.mrpPaise)}
              </span>
              <span className="text-[12px] font-medium text-sage-deep">
                Save {savePct}%
              </span>
            </>
          ) : null}
        </div>

        {visibleColours.length > 0 ? (
          <div className="mt-1 flex items-center gap-1.5">
            {visibleColours.map((c) => (
              <span
                key={c}
                title={c}
                className="h-3 w-3 rounded-full border border-mist"
                style={{ backgroundColor: COLOUR_SWATCH_MAP[c] ?? "#B9B6AE" }}
              />
            ))}
            {extraColours > 0 ? (
              <span className="text-[11px] text-pewter">+{extraColours}</span>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
