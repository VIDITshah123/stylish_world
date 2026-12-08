import Link from "next/link";
import { Lock, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import {
  ProductCard,
  type ProductCardData,
} from "@/components/shop/product-card";
import { serverApiGet } from "@/lib/server-api";

interface HomeData {
  blocks: Array<{
    id: string;
    placement: string;
    type: string;
    payload: Record<string, unknown>;
  }>;
  newArrivals: ProductCardData[];
  bestSellers: ProductCardData[];
}

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let data: HomeData = { blocks: [], newArrivals: [], bestSellers: [] };
  try {
    data = await serverApiGet<HomeData>("/api/v1/cms/home");
  } catch {
    // Graceful empty fallback if API is starting up during build
  }

  const quartetBlock = data.blocks.find((b) => b.placement === "home_quartet");
  const quartetItems = (quartetBlock?.payload?.items as Array<{
    title: string;
    linkLabel: string;
    href: string;
    image: string;
  }>) ?? [
    {
      title: "Clothing",
      linkLabel: "Shop clothing",
      href: "/c/clothing",
      image: "/api/v1/media/placeholder/clothing",
    },
    {
      title: "Shoes",
      linkLabel: "Shop shoes",
      href: "/c/shoes",
      image: "/api/v1/media/placeholder/shoes",
    },
    {
      title: "Watches",
      linkLabel: "Shop watches",
      href: "/c/watches",
      image: "/api/v1/media/placeholder/watches",
    },
    {
      title: "Perfumes",
      linkLabel: "Shop perfumes",
      href: "/c/perfumes",
      image: "/api/v1/media/placeholder/perfumes",
    },
  ];

  const editorialBlock = data.blocks.find(
    (b) => b.placement === "home_editorial",
  );
  const editorial = (editorialBlock?.payload ?? {
    headline: "Objects chosen for quiet permanence",
    body: "From European flax linen and Blake-stitched calfskin to small-batch perfumery, every piece is curated to age with grace.",
    linkLabel: "Our story",
    href: "/about",
    image: "/api/v1/media/placeholder/editorial",
  }) as {
    headline: string;
    body: string;
    linkLabel: string;
    href: string;
    image: string;
  };

  return (
    <div className="mx-auto max-w-container-wide px-4 pb-16 md:px-12">
      {/* Hero: 4-family quartet (UI_UX §6.1) */}
      <section aria-label="Featured collections" className="pt-4 md:pt-8">
        <h1 className="sr-only">
          Stylish World — Clothing, Shoes, Watches, and Perfumes
        </h1>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6">
          {quartetItems.map((item, idx) => (
            <Link
              key={item.title}
              href={item.href}
              className="group flex flex-col border border-mist bg-fog p-2.5 transition-colors duration-state ease-standard hover:border-sage-deep/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink md:p-3"
            >
              <div className="aspect-[4/5] w-full overflow-hidden rounded-none border border-mist/60 bg-paper">
                <img
                  src={item.image}
                  alt={item.title}
                  loading={idx < 2 ? "eager" : "lazy"}
                  className="h-full w-full object-cover transition-transform duration-panel ease-standard group-hover:scale-[1.02]"
                />
              </div>
              <div className="mt-3 px-0.5 pb-1">
                <p className="font-display text-[26px] leading-[32px] font-normal text-ink md:text-[32px] md:leading-[40px]">
                  {item.title}
                </p>
                <span className="mt-0.5 inline-block text-[14px] font-medium tracking-[0.04em] text-sage-deep underline-offset-4 group-hover:underline">
                  {item.linkLabel}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* New arrivals */}
      <section
        aria-labelledby="heading-new-arrivals"
        className="mt-16 md:mt-24"
      >
        <div className="mb-6 flex items-baseline justify-between border-b border-mist pb-3">
          <h2
            id="heading-new-arrivals"
            className="font-display text-[28px] leading-[34px] font-normal text-ink md:text-[40px] md:leading-[46px]"
          >
            New arrivals
          </h2>
          <Link
            href="/c/clothing"
            className="text-[14px] font-medium tracking-[0.04em] text-ink underline-offset-4 hover:underline"
          >
            View all
          </Link>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-2 snap-x md:grid md:grid-cols-4 md:gap-6 md:overflow-visible">
          {data.newArrivals.map((p, idx) => (
            <div key={p.id} className="w-[46%] shrink-0 snap-start md:w-auto">
              <ProductCard product={p} priority={idx === 0} />
            </div>
          ))}
        </div>
      </section>

      {/* Editorial split */}
      <section className="mt-16 grid items-center gap-8 border border-mist bg-ochre-tint p-6 md:mt-24 md:grid-cols-12 md:gap-12 md:p-12">
        <div className="aspect-[4/5] w-full overflow-hidden border border-mist bg-fog md:col-span-6 md:aspect-[16/10]">
          <img
            src={editorial.image}
            alt={editorial.headline}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="max-w-measure space-y-4 md:col-span-6">
          <h2 className="font-display text-[28px] leading-[34px] font-normal text-ink md:text-[40px] md:leading-[46px]">
            {editorial.headline}
          </h2>
          <p className="text-[16px] leading-[26px] text-graphite">
            {editorial.body}
          </p>
          <Link
            href={editorial.href}
            className="inline-block text-[15px] font-medium tracking-[0.04em] text-ochre underline underline-offset-4 hover:text-ink"
          >
            {editorial.linkLabel}
          </Link>
        </div>
      </section>

      {/* Best sellers */}
      <section
        aria-labelledby="heading-best-sellers"
        className="mt-16 md:mt-24"
      >
        <div className="mb-6 flex items-baseline justify-between border-b border-mist pb-3">
          <h2
            id="heading-best-sellers"
            className="font-display text-[28px] leading-[34px] font-normal text-ink md:text-[40px] md:leading-[46px]"
          >
            Best sellers
          </h2>
          <Link
            href="/c/shoes"
            className="text-[14px] font-medium tracking-[0.04em] text-ink underline-offset-4 hover:underline"
          >
            View all
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-4 md:gap-x-6 md:gap-y-10">
          {data.bestSellers.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      {/* Quiet trust row */}
      <section
        aria-label="Store commitments"
        className="mt-16 grid grid-cols-2 gap-6 border border-mist bg-slate-tint px-6 py-8 md:mt-24 md:grid-cols-4 md:px-10"
      >
        <div className="flex items-center gap-3 text-[14px] text-slate">
          <ShieldCheck className="h-5 w-5 shrink-0 stroke-[1.5] text-slate" />
          <span>Genuine products</span>
        </div>
        <div className="flex items-center gap-3 text-[14px] text-slate">
          <RotateCcw className="h-5 w-5 shrink-0 stroke-[1.5] text-slate" />
          <span>Easy 7-day returns</span>
        </div>
        <div className="flex items-center gap-3 text-[14px] text-slate">
          <Lock className="h-5 w-5 shrink-0 stroke-[1.5] text-slate" />
          <span>Secure payments</span>
        </div>
        <div className="flex items-center gap-3 text-[14px] text-slate">
          <Truck className="h-5 w-5 shrink-0 stroke-[1.5] text-slate" />
          <span>Delivery across India</span>
        </div>
      </section>
    </div>
  );
}
