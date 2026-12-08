"use client";

import { useQuery } from "@tanstack/react-query";
import { ProductCard } from "@/components/shop/product-card";
import { apiFetch } from "@/lib/api-client";

export default function WishlistPage() {
  const q = useQuery({
    queryKey: ["wishlist"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          name: string;
          slug: string;
          price_paise: number;
          mrp_paise: number;
          image_url: string | null;
        }>;
      }>("/api/v1/me/wishlist"),
  });

  const items = q.data?.items ?? [];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-[32px] font-normal text-ink">
        Wishlist
      </h1>
      {items.length === 0 ? (
        <p className="text-[15px] text-pewter">No saved items yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {items.map((p) => (
            <ProductCard
              key={p.id}
              product={{
                id: p.id,
                name: p.name,
                slug: p.slug,
                pricePaise: p.price_paise,
                mrpPaise: p.mrp_paise,
                image_url: p.image_url,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
