"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { ProductCard, type ProductCardData } from "./product-card";
import { useShop } from "./bag-context";

export interface PlpResponse {
  items: ProductCardData[];
  total: number;
  facets: {
    sizes: string[];
    colours: string[];
    brands: Array<{ slug: string; name: string }>;
  };
}

export function PlpClient({
  categoryTitle,
  categorySlug,
  initialData,
}: {
  categoryTitle: string;
  categorySlug?: string;
  initialData: PlpResponse;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addToBag } = useShop();
  const [filterSheetOpen, setFilterSheetOpen] = React.useState(false);

  const activeSize = searchParams.get("size") ?? "";
  const activeColour = searchParams.get("colour") ?? "";
  const activeBrand = searchParams.get("brand") ?? "";
  const activeInStock = searchParams.get("inStock") === "true";
  const activeSort = searchParams.get("sort") ?? "newest";

  const updateFilter = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    const qs = next.toString();
    const base = categorySlug ? `/c/${categorySlug}` : "/search";
    router.push(qs ? `${base}?${qs}` : base);
  };

  const clearAllFilters = () => {
    const base = categorySlug ? `/c/${categorySlug}` : "/search";
    const q = searchParams.get("q");
    router.push(q ? `${base}?q=${encodeURIComponent(q)}` : base);
  };

  const appliedChips: Array<{ key: string; label: string }> = [];
  if (activeSize)
    appliedChips.push({ key: "size", label: `Size: ${activeSize}` });
  if (activeColour)
    appliedChips.push({ key: "colour", label: `Colour: ${activeColour}` });
  if (activeBrand)
    appliedChips.push({ key: "brand", label: `Brand: ${activeBrand}` });
  if (activeInStock)
    appliedChips.push({ key: "inStock", label: "In stock only" });

  const filterPanel = (
    <div className="space-y-6 text-[14px]">
      <div>
        <h3 className="mb-2.5 font-medium tracking-[0.04em] text-ink">
          Availability
        </h3>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-graphite">
          <input
            type="checkbox"
            checked={activeInStock}
            onChange={(e) =>
              updateFilter("inStock", e.target.checked ? "true" : null)
            }
            className="h-5 w-5 accent-ink"
          />
          <span>In stock only</span>
        </label>
      </div>

      {initialData.facets.sizes.length > 0 ? (
        <div className="border-t border-mist pt-4">
          <h3 className="mb-2.5 font-medium tracking-[0.04em] text-ink">
            Size
          </h3>
          <div className="flex flex-wrap gap-2">
            {initialData.facets.sizes.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() =>
                  updateFilter("size", activeSize === sz ? null : sz)
                }
                className={`min-h-[44px] min-w-[44px] rounded-control border px-3 text-[13px] ${
                  activeSize === sz
                    ? "border-ink bg-ink text-paper"
                    : "border-mist bg-paper text-ink hover:border-ink"
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {initialData.facets.colours.length > 0 ? (
        <div className="border-t border-mist pt-4">
          <h3 className="mb-2.5 font-medium tracking-[0.04em] text-ink">
            Colour
          </h3>
          <div className="flex flex-col gap-1">
            {initialData.facets.colours.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() =>
                  updateFilter("colour", activeColour === col ? null : col)
                }
                className={`flex min-h-[44px] items-center justify-between px-2 text-left ${
                  activeColour === col
                    ? "bg-fog font-medium text-ink"
                    : "text-graphite hover:bg-fog"
                }`}
              >
                <span>{col}</span>
                {activeColour === col ? <span>✓</span> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {initialData.facets.brands.length > 0 ? (
        <div className="border-t border-mist pt-4">
          <h3 className="mb-2.5 font-medium tracking-[0.04em] text-ink">
            Brand
          </h3>
          <div className="flex flex-col gap-1">
            {initialData.facets.brands.map((b) => (
              <button
                key={b.slug}
                type="button"
                onClick={() =>
                  updateFilter("brand", activeBrand === b.slug ? null : b.slug)
                }
                className={`flex min-h-[44px] items-center justify-between px-2 text-left ${
                  activeBrand === b.slug
                    ? "bg-fog font-medium text-ink"
                    : "text-graphite hover:bg-fog"
                }`}
              >
                <span>{b.name}</span>
                {activeBrand === b.slug ? <span>✓</span> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto max-w-container-wide px-4 py-8 md:px-12 md:py-12">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4 border-b border-mist pb-5">
        <div>
          <h1 className="font-display text-[34px] leading-[40px] font-normal text-ink md:text-[56px] md:leading-[62px]">
            {categoryTitle}
          </h1>
          <p className="mt-1 text-[14px] tabular-nums text-pewter">
            {initialData.total} {initialData.total === 1 ? "item" : "items"}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="plp-sort" className="text-[14px] text-pewter">
            Sort
          </label>
          <select
            id="plp-sort"
            value={activeSort}
            onChange={(e) => updateFilter("sort", e.target.value)}
            className="h-[44px] rounded-control border border-mist bg-paper px-3 text-[14px] text-ink focus:border-ink focus:outline-none"
          >
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="popularity">Popularity</option>
          </select>
        </div>
      </div>

      {/* Applied filter chips */}
      {appliedChips.length > 0 ? (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {appliedChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => updateFilter(chip.key, null)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-pill border border-ink px-3 text-[13px] text-ink hover:bg-fog"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAllFilters}
            className="px-2 text-[13px] text-pewter underline underline-offset-4 hover:text-ink"
          >
            Clear all
          </button>
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Desktop left filter rail (240px) */}
        <aside className="hidden lg:col-span-3 lg:block">{filterPanel}</aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {initialData.items.length === 0 ? (
            <div className="border border-mist px-6 py-16 text-center">
              <p className="text-[16px] text-graphite">
                No matches for these filters.
              </p>
              <div className="mt-5">
                <Button variant="secondary" onClick={clearAllFilters}>
                  Clear filters
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-3 md:gap-x-6 md:gap-y-10">
              {initialData.items.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onQuickAdd={(vid) => void addToBag(vid, 1)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile sticky Filter bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-mist bg-paper p-3 lg:hidden">
        <Button
          variant="secondary"
          fullWidth
          onClick={() => setFilterSheetOpen(true)}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filter{appliedChips.length > 0 ? ` (${appliedChips.length})` : ""} ·
          Sort
        </Button>
      </div>

      <Drawer
        open={filterSheetOpen}
        onOpenChange={setFilterSheetOpen}
        title="Filters"
        side="bottom"
      >
        {filterPanel}
        <div className="mt-6 border-t border-mist pt-4">
          <Button fullWidth onClick={() => setFilterSheetOpen(false)}>
            Show {initialData.total} results
          </Button>
        </div>
      </Drawer>
    </div>
  );
}
