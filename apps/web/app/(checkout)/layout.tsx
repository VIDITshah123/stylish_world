import * as React from "react";
import Link from "next/link";
import { ShopProvider } from "@/components/shop/bag-context";

export default function CheckoutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ShopProvider>
      <div className="min-h-screen bg-paper">
        <header className="border-b border-mist">
          <div className="mx-auto flex h-[64px] max-w-container-wide items-center justify-between px-4 md:px-12">
            <Link
              href="/bag"
              className="text-[14px] text-pewter hover:text-ink"
            >
              ← Back to bag
            </Link>
            <Link href="/" aria-label="Stylish World">
              <img
                src="/brand/sw-wordmark.svg"
                alt="Stylish World"
                className="h-[28px] w-auto"
              />
            </Link>
            <div className="w-20 text-right text-[12px] text-pewter">
              Secure
            </div>
          </div>
        </header>
        <main id="main-content">{children}</main>
      </div>
    </ShopProvider>
  );
}
