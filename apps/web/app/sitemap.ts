import type { MetadataRoute } from "next";
import { serverApiGet } from "@/lib/server-api";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const urls: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/about`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/contact`, changeFrequency: "monthly", priority: 0.4 },
  ];

  try {
    const cats = await serverApiGet<{ items: Array<{ slug: string }> }>(
      "/api/v1/catalog/categories",
    );
    for (const c of cats.items) {
      urls.push({
        url: `${base}/c/${c.slug}`,
        changeFrequency: "daily",
        priority: 0.8,
      });
    }
    const prods = await serverApiGet<{ items: Array<{ slug: string }> }>(
      "/api/v1/catalog/products?limit=60",
    );
    for (const p of prods.items) {
      urls.push({
        url: `${base}/p/${p.slug}`,
        changeFrequency: "weekly",
        priority: 0.9,
      });
    }
  } catch {
    // Fallback static entries only
  }
  return urls;
}
