import type { Metadata } from "next";
import Link from "next/link";
import { PlpClient, type PlpResponse } from "@/components/shop/plp-client";
import { serverApiGet } from "@/lib/server-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const categorySlug = slug[0] ?? "clothing";
  const title = categorySlug.charAt(0).toUpperCase() + categorySlug.slice(1);
  return {
    title,
    alternates: { canonical: `/c/${categorySlug}` },
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const categorySlug = slug[0] ?? "clothing";

  const qs = new URLSearchParams();
  qs.set("category", categorySlug);
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === "string" && v) qs.set(k, v);
  }

  let data: PlpResponse = {
    items: [],
    total: 0,
    facets: { sizes: [], colours: [], brands: [] },
  };
  try {
    data = await serverApiGet<PlpResponse>(
      `/api/v1/catalog/products?${qs.toString()}`,
    );
  } catch {
    // Fallback empty
  }

  const title = categorySlug.charAt(0).toUpperCase() + categorySlug.slice(1);

  return (
    <>
      <nav
        aria-label="Breadcrumb"
        className="mx-auto max-w-container-wide px-4 pt-6 text-[13px] text-pewter md:px-12"
      >
        <Link href="/" className="hover:underline">
          Home
        </Link>{" "}
        / <span className="text-ink">{title}</span>
      </nav>
      <PlpClient
        categoryTitle={title}
        categorySlug={categorySlug}
        initialData={data}
      />
    </>
  );
}
