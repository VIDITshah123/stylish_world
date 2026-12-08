import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { serverApiGet } from "@/lib/server-api";

export const dynamic = "force-dynamic";

const ALLOWED_SLUGS = new Set([
  "about",
  "contact",
  "faq",
  "shipping-policy",
  "returns-policy",
  "privacy",
  "terms",
]);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!ALLOWED_SLUGS.has(slug)) return {};
  try {
    const { page } = await serverApiGet<{ page: { title: string } }>(
      `/api/v1/cms/pages/${slug}`,
    );
    return { title: page.title };
  } catch {
    return {};
  }
}

export default async function StaticCmsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!ALLOWED_SLUGS.has(slug)) notFound();

  let page: { title: string; body: string; updated_at: string };
  try {
    const res = await serverApiGet<{ page: typeof page }>(
      `/api/v1/cms/pages/${slug}`,
    );
    page = res.page;
  } catch {
    notFound();
  }

  return (
    <article className="mx-auto max-w-measure px-4 py-12 md:px-0 md:py-16">
      <h1 className="font-display text-[34px] leading-[40px] font-normal text-ink md:text-[52px] md:leading-[58px]">
        {page.title}
      </h1>
      <div className="my-6 h-[1px] bg-mist" />
      <div
        className="space-y-4 text-[16px] leading-[26px] text-graphite"
        dangerouslySetInnerHTML={{ __html: page.body }}
      />
      <p className="mt-10 text-[12px] text-pewter">
        Last updated: {page.updated_at?.slice(0, 10) ?? "2026-12-07"}
      </p>
    </article>
  );
}
