"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export function StoreFooter() {
  const { showToast } = useToast();
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      await apiFetch("/api/v1/cms/newsletter", {
        method: "POST",
        json: { email },
      });
      setEmail("");
      showToast({ message: "Subscribed to Stylish World updates" });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to subscribe",
        isError: true,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <footer className="mt-20 border-t border-mist bg-fog">
      <div className="mx-auto max-w-container-wide px-4 py-14 md:px-12">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-4">
            <img
              src="/brand/sw-lockup.svg"
              alt="Stylish World"
              className="h-[68px] w-auto"
            />
            <p className="text-[14px] leading-[22px] text-pewter">
              Clothing, shoes, watches, and perfumes curated for India. Prices
              in INR, inclusive of GST.
            </p>
          </div>

          <div>
            <h2 className="mb-3 text-[14px] font-medium tracking-[0.04em] text-ink">
              Shop
            </h2>
            <ul className="space-y-2 text-[14px] text-graphite">
              <li>
                <Link href="/c/clothing" className="hover:underline">
                  Clothing
                </Link>
              </li>
              <li>
                <Link href="/c/shoes" className="hover:underline">
                  Shoes
                </Link>
              </li>
              <li>
                <Link href="/c/watches" className="hover:underline">
                  Watches
                </Link>
              </li>
              <li>
                <Link href="/c/perfumes" className="hover:underline">
                  Perfumes
                </Link>
              </li>
              <li>
                <Link
                  href="/size-guide/mens-shirts"
                  className="hover:underline"
                >
                  Size guides
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="mb-3 text-[14px] font-medium tracking-[0.04em] text-ink">
              Care &amp; Policies
            </h2>
            <ul className="space-y-2 text-[14px] text-graphite">
              <li>
                <Link href="/about" className="hover:underline">
                  About us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:underline">
                  Contact
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:underline">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/shipping-policy" className="hover:underline">
                  Shipping policy
                </Link>
              </li>
              <li>
                <Link href="/returns-policy" className="hover:underline">
                  Returns &amp; exchanges
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:underline">
                  Privacy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:underline">
                  Terms
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="mb-3 text-[14px] font-medium tracking-[0.04em] text-ink">
              Notes
            </h2>
            <p className="mb-3 text-[14px] text-pewter">
              Occasional letters on new arrivals and small-batch releases.
            </p>
            <form onSubmit={handleSubscribe} className="flex flex-col gap-2">
              <Input
                label="Email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Button type="submit" variant="secondary" loading={loading}>
                Join
              </Button>
            </form>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-mist pt-6 text-[12px] text-pewter md:flex-row md:items-center">
          <p>
            © {new Date().getFullYear()} Stylish World. All prices inclusive of
            applicable GST.
          </p>
          <p>UPI · Cards · Netbanking · Cash on Delivery across India</p>
        </div>
      </div>
    </footer>
  );
}
