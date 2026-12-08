"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { formatInr, isStaffRole, type Role } from "@stylish-world/shared";
import { Drawer } from "@/components/ui/drawer";
import { apiFetch } from "@/lib/api-client";
import { useShop } from "./bag-context";

const NAV_ITEMS = [
  { label: "Clothing", href: "/c/clothing" },
  { label: "Shoes", href: "/c/shoes" },
  { label: "Watches", href: "/c/watches" },
  { label: "Perfumes", href: "/c/perfumes" },
  { label: "Accessories", href: "/c/accessories" },
] as const;

export function StoreHeader({
  announcementText = "Free delivery across India on orders above ₹1,999",
  announcementHref = "/c/clothing",
}: {
  announcementText?: string;
  announcementHref?: string;
}) {
  const router = useRouter();
  const { user, cart, setBagOpen } = useShop();
  const [announcementVisible, setAnnouncementVisible] = React.useState(true);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [suggestions, setSuggestions] = React.useState<{
    products: Array<{
      id: string;
      name: string;
      slug: string;
      price_paise: number;
      image_url: string | null;
    }>;
    categories: Array<{ name: string; slug: string }>;
    brands: Array<{ name: string; slug: string }>;
  } | null>(null);
  const [animateRule, setAnimateRule] = React.useState(false);

  React.useEffect(() => {
    try {
      if (!sessionStorage.getItem("sw_rule_drawn")) {
        setAnimateRule(true);
        sessionStorage.setItem("sw_rule_drawn", "1");
      }
    } catch {
      // ignore storage unavailability
    }
  }, []);

  React.useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!searchOpen || trimmed.length < 2) {
      setSuggestions(null);
      return;
    }
    const timer = setTimeout(() => {
      void apiFetch<NonNullable<typeof suggestions>>(
        `/api/v1/catalog/suggest?q=${encodeURIComponent(trimmed)}`,
      )
        .then(setSuggestions)
        .catch(() => setSuggestions(null));
    }, 150);
    return () => clearTimeout(timer);
  }, [searchOpen, searchQuery]);

  const bagCount = cart?.items.reduce((sum, i) => sum + i.qty, 0) ?? 0;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-mist bg-fog/95 backdrop-blur-sm">
      {announcementVisible && announcementText ? (
        <div className="flex items-center justify-between border-b border-mist bg-slate-tint px-4 py-2 text-[13px] text-slate md:px-12">
          <div className="w-6" aria-hidden="true" />
          <Link
            href={announcementHref}
            className="truncate text-center font-medium text-slate hover:underline"
          >
            {announcementText}
          </Link>
          <button
            type="button"
            onClick={() => setAnnouncementVisible(false)}
            aria-label="Dismiss announcement"
            className="flex h-6 w-6 items-center justify-center text-slate hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <div className="mx-auto flex h-[56px] max-w-container-wide items-center justify-between px-4 md:h-[72px] md:px-12">
        {/* Left: mobile hamburger + desktop left nav */}
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            className="flex h-[44px] w-[44px] -ml-2 items-center justify-center text-ink lg:hidden"
          >
            <Menu className="h-5 w-5 stroke-[1.5]" />
          </button>

          <nav
            aria-label="Primary categories"
            className="hidden items-center gap-6 lg:flex"
          >
            {NAV_ITEMS.slice(0, 3).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-[15px] font-medium tracking-[0.04em] text-graphite hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Center: Wordmark SVG (never retyped as web font) */}
        <Link
          href="/"
          aria-label="Stylish World Home"
          className="flex items-center justify-center py-1"
        >
          <img
            src="/brand/sw-wordmark.svg"
            alt="Stylish World"
            className="h-[28px] w-auto md:h-[32px]"
          />
        </Link>

        {/* Right: remaining nav + Search + Account + Bag */}
        <div className="flex items-center gap-1 md:gap-4">
          <nav
            aria-label="More categories"
            className="mr-2 hidden items-center gap-6 lg:flex"
          >
            {NAV_ITEMS.slice(3).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-[15px] font-medium tracking-[0.04em] text-graphite hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search"
            className="flex h-[44px] w-[44px] items-center justify-center text-ink hover:bg-fog"
          >
            <Search className="h-5 w-5 stroke-[1.5]" />
          </button>

          <Link
            href={user ? "/account" : "/sign-in"}
            aria-label={user ? "My account" : "Sign in"}
            className="hidden h-[44px] items-center gap-1.5 px-2 text-[14px] font-medium tracking-[0.04em] text-ink hover:bg-fog sm:inline-flex"
          >
            <User className="h-5 w-5 stroke-[1.5]" />
            {user ? (
              <span className="hidden md:inline">
                {user.name?.split(" ")[0] ?? "Account"}
              </span>
            ) : null}
          </Link>

          {user && isStaffRole(user.role as Role) ? (
            <Link
              href="/admin"
              className="hidden rounded-control border border-mist px-2.5 py-1 text-[12px] font-medium tracking-[0.04em] text-ink hover:border-ink md:inline-flex"
            >
              Admin
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => setBagOpen(true)}
            aria-label={`Bag, ${bagCount} items`}
            className="relative flex h-[44px] min-w-[44px] items-center justify-center gap-1 px-1.5 text-ink hover:bg-fog"
          >
            <ShoppingBag className="h-5 w-5 stroke-[1.5]" />
            <span
              aria-live="polite"
              className="text-[13px] font-medium tabular-nums"
            >
              {bagCount}
            </span>
          </button>
        </div>
      </div>

      {/* The signature Rule */}
      <div
        aria-hidden="true"
        className={`h-[1px] w-full bg-mist ${animateRule ? "sw-rule-animate bg-ink" : ""}`}
      />

      {/* Mobile Navigation Drawer */}
      <Drawer
        open={menuOpen}
        onOpenChange={setMenuOpen}
        title="Menu"
        side="left"
      >
        <nav
          aria-label="Mobile menu"
          className="flex flex-col divide-y divide-mist"
        >
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[52px] items-center justify-between text-[16px] font-medium text-ink"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href={user ? "/account" : "/sign-in"}
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[52px] items-center text-[16px] text-graphite"
          >
            {user ? "My account" : "Continue with Google"}
          </Link>
          {user && isStaffRole(user.role as Role) ? (
            <Link
              href="/admin"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[52px] items-center text-[16px] font-medium text-sage-deep"
            >
              Open Admin
            </Link>
          ) : null}
        </nav>
      </Drawer>

      {/* Search Overlay */}
      {searchOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search catalog"
          className="fixed inset-0 z-50 bg-paper p-4 md:p-12"
        >
          <div className="mx-auto max-w-container">
            <div className="flex items-center justify-between border-b border-ink pb-3">
              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-1 items-center gap-3"
              >
                <Search className="h-5 w-5 text-pewter" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search shirts, leather shoes, watches, perfumes..."
                  className="w-full bg-transparent text-[18px] text-ink placeholder:text-pewter focus:outline-none"
                />
              </form>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="flex h-[44px] w-[44px] items-center justify-center text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-8 grid gap-8 md:grid-cols-3">
              {!suggestions ? (
                <div>
                  <p className="mb-3 text-[13px] font-medium tracking-[0.04em] text-pewter">
                    Popular categories
                  </p>
                  <ul className="space-y-2">
                    {NAV_ITEMS.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setSearchOpen(false)}
                          className="text-[16px] text-ink hover:underline"
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <>
                  <div className="md:col-span-2">
                    <p className="mb-3 text-[13px] font-medium tracking-[0.04em] text-pewter">
                      Products
                    </p>
                    {suggestions.products.length === 0 ? (
                      <p className="text-[15px] text-pewter">
                        No matching products for &ldquo;{searchQuery}&rdquo;.
                      </p>
                    ) : (
                      <ul className="divide-y divide-mist">
                        {suggestions.products.map((p) => (
                          <li key={p.id}>
                            <Link
                              href={`/p/${p.slug}`}
                              onClick={() => setSearchOpen(false)}
                              className="flex items-center gap-4 py-3 hover:bg-fog"
                            >
                              <img
                                src={
                                  p.image_url ??
                                  "/api/v1/media/placeholder/clothing"
                                }
                                alt=""
                                className="h-14 w-11 bg-fog object-cover"
                              />
                              <div className="flex-1">
                                <p className="text-[15px] font-medium text-ink">
                                  {p.name}
                                </p>
                                <p className="text-[14px] tabular-nums text-pewter">
                                  {formatInr(p.price_paise)}
                                </p>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <p className="mb-3 text-[13px] font-medium tracking-[0.04em] text-pewter">
                      Categories &amp; Brands
                    </p>
                    <ul className="space-y-2">
                      {suggestions.categories.map((c) => (
                        <li key={c.slug}>
                          <Link
                            href={`/c/${c.slug}`}
                            onClick={() => setSearchOpen(false)}
                            className="text-[15px] text-ink hover:underline"
                          >
                            {c.name}
                          </Link>
                        </li>
                      ))}
                      {suggestions.brands.map((b) => (
                        <li key={b.slug} className="text-[15px] text-pewter">
                          {b.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
