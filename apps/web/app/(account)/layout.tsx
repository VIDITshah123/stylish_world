"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BagDrawer } from "@/components/shop/bag-drawer";
import { ShopProvider, useShop } from "@/components/shop/bag-context";
import { StoreFooter } from "@/components/shop/footer";
import { StoreHeader } from "@/components/shop/header";
import { Button } from "@/components/ui/button";

const ACCOUNT_NAV = [
  { label: "Overview", href: "/account" },
  { label: "Orders", href: "/account/orders" },
  { label: "Addresses", href: "/account/addresses" },
  { label: "Wishlist", href: "/account/wishlist" },
  { label: "Profile", href: "/account/profile" },
] as const;

function AccountShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useShop();

  if (!user) {
    return (
      <div className="mx-auto max-w-[440px] px-4 py-16 text-center">
        <h1 className="font-display text-[32px] font-normal text-ink">
          My account
        </h1>
        <p className="mt-2 text-[15px] text-pewter">
          Sign in with Google to view your orders, saved addresses, and returns.
        </p>
        <div className="mt-6">
          <Link
            href={`/sign-in?returnTo=${encodeURIComponent(pathname || "/account")}`}
          >
            <Button fullWidth>Continue with Google</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-container-wide px-4 py-8 md:px-12 md:py-12">
      <div className="grid gap-10 md:grid-cols-12">
        <aside className="min-w-0 md:col-span-3">
          <nav
            aria-label="Account navigation"
            className="flex gap-4 overflow-x-auto border-b border-mist pb-3 md:flex-col md:gap-1 md:border-b-0 md:border-r md:pb-0 md:pr-6"
          >
            {ACCOUNT_NAV.map((item) => {
              const active =
                item.href === "/account"
                  ? pathname === "/account"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`min-h-[44px] whitespace-nowrap px-3 py-2 text-[15px] tracking-[0.02em] ${
                    active
                      ? "border-b-2 border-ink font-medium text-ink md:border-b-0 md:border-l-2"
                      : "text-pewter hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>
        <div className="min-w-0 md:col-span-9">{children}</div>
      </div>
    </div>
  );
}

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ShopProvider>
      <div className="flex min-h-screen flex-col">
        <StoreHeader />
        <main id="main-content" className="flex-1">
          <AccountShell>{children}</AccountShell>
        </main>
        <StoreFooter />
        <BagDrawer />
      </div>
    </ShopProvider>
  );
}
