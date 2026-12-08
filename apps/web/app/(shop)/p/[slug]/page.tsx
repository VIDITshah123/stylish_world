import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PdpClient, type PdpData } from "@/components/shop/pdp-client";
import { serverApiGet } from "@/lib/server-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const data = await serverApiGet<PdpData>(
      `/api/v1/catalog/products/${slug}`,
    );
    return {
      title: data.product.name,
      description: data.product.shortDescription ?? undefined,
      alternates: { canonical: `/p/${slug}` },
      openGraph: {
        title: data.product.name,
        description: data.product.shortDescription ?? undefined,
        images: data.images[0]?.url ? [data.images[0].url] : undefined,
      },
    };
  } catch {
    return { title: "Product" };
  }
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let data: PdpData;
  try {
    data = await serverApiGet<PdpData>(`/api/v1/catalog/products/${slug}`);
  } catch {
    notFound();
  }

  const firstVariant = data.variants[0];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: data.product.name,
    description: data.product.shortDescription ?? undefined,
    image: data.images.map((i) => i.url),
    brand: data.product.brandName
      ? { "@type": "Brand", name: data.product.brandName }
      : undefined,
    offers: firstVariant
      ? {
          "@type": "Offer",
          priceCurrency: "INR",
          price: (firstVariant.price_paise / 100).toFixed(2),
          availability:
            firstVariant.available > 0
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
        }
      : undefined,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PdpClient data={data} />
    </>
  );
}
