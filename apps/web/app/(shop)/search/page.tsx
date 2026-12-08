import type { Metadata } from "next";
import Link from "next/link";
import { PlpClient, type PlpResponse } from "@/components/shop/plp-client";
import { serverApiGet } from "@/lib/server-api";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";

  let data: PlpResponse = {
    items: [],
    total: 0,
    facets: { sizes: [], colours: [], brands: [] },
  };

  if (q) {
    const qs = new URLSearchParams();
    qs.set("q", q);
    for (const [k, v] of Object.entries(sp)) {
      if (k !== "q" && typeof v === "string" && v) qs.set(k, v);
    }
    try {
      data = await serverApiGet<PlpResponse>(
        `/api/v1/catalog/products?${qs.toString()}`,
      );
    } catch {
      // ignore
    }
  }

  if (q && data.total === 0) {
    return (
      <div className="mx-auto max-w-container-wide px-4 py-16 text-center md:px-12">
        <h1 className="font-display text-[34px] font-normal text-ink">
          No results for &ldquo;{q}&rdquo;
        </h1>
        <p className="mt-3 text-[16px] text-pewter">
          We couldn&apos;t find anything for &lsquo;{q}&rsquo;. Try a different
          word, or browse the collections below.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {["clothing", "shoes", "watches", "perfumes"].map((c) => (
            <Link
              key={c}
              href={`/c/${c}`}
              className="rounded-control border border-ink px-5 py-2.5 text-[14px] font-medium capitalize text-ink hover:bg-fog"
            >
              {c}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <PlpClient
      categoryTitle={q ? `Results for "${q}"` : "Search"}
      initialData={data}
    />
  );
}
