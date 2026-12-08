import * as React from "react";
import { BagDrawer } from "@/components/shop/bag-drawer";
import { ShopProvider } from "@/components/shop/bag-context";
import { StoreFooter } from "@/components/shop/footer";
import { StoreHeader } from "@/components/shop/header";

export default function ShopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ShopProvider>
      <div className="flex min-h-screen flex-col">
        <StoreHeader />
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <StoreFooter />
        <BagDrawer />
      </div>
    </ShopProvider>
  );
}
