"use client";

import Link from "next/link";
import { useShop } from "@/components/shop/bag-context";

export default function AccountOverviewPage() {
  const { user } = useShop();

  return (
    <div className="space-y-6">
      <h1 className="font-display text-[32px] font-normal text-ink">
        Hello{user?.name ? `, ${user.name}` : ""}
      </h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/account/orders"
          className="border border-mist p-5 transition-colors hover:border-ink"
        >
          <p className="text-[16px] font-medium text-ink">
            Orders &amp; returns
          </p>
          <p className="mt-1 text-[14px] text-pewter">
            Track shipments, download GST invoices, or request a return.
          </p>
        </Link>
        <Link
          href="/account/addresses"
          className="border border-mist p-5 transition-colors hover:border-ink"
        >
          <p className="text-[16px] font-medium text-ink">Saved addresses</p>
          <p className="mt-1 text-[14px] text-pewter">
            Manage delivery addresses and default PIN codes.
          </p>
        </Link>
        <Link
          href="/account/wishlist"
          className="border border-mist p-5 transition-colors hover:border-ink"
        >
          <p className="text-[16px] font-medium text-ink">Wishlist</p>
          <p className="mt-1 text-[14px] text-pewter">Items saved for later.</p>
        </Link>
        <Link
          href="/account/profile"
          className="border border-mist p-5 transition-colors hover:border-ink"
        >
          <p className="text-[16px] font-medium text-ink">
            Profile &amp; security
          </p>
          <p className="mt-1 text-[14px] text-pewter">
            Update contact details, export data, or sign out of all devices.
          </p>
        </Link>
      </div>
    </div>
  );
}
