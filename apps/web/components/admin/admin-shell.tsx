"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Boxes,
  CheckSquare,
  Command,
  LayoutDashboard,
  Package,
  Search,
  ShoppingCart,
} from "lucide-react";
import {
  hasPermission,
  isStaffRole,
  type Permission,
  type Role,
} from "@stylish-world/shared";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { apiFetch, setClientCsrfToken } from "@/lib/api-client";

interface MeResponse {
  user: {
    id: string;
    email: string;
    name: string | null;
    role: Role;
  };
  csrfToken: string;
}

interface NavGroup {
  group: string;
  items: Array<{ label: string; href: string; perm: Permission }>;
}

const ADMIN_NAV: NavGroup[] = [
  {
    group: "Sell",
    items: [
      { label: "Dashboard", href: "/admin", perm: "orders:read" },
      { label: "Orders", href: "/admin/orders", perm: "orders:read" },
      { label: "Returns", href: "/admin/returns", perm: "returns:manage" },
      { label: "Ops checklist", href: "/admin/ops", perm: "orders:read" },
      { label: "Customers", href: "/admin/customers", perm: "customers:read" },
    ],
  },
  {
    group: "Stock",
    items: [
      { label: "Products", href: "/admin/products", perm: "catalog:read" },
      { label: "Categories", href: "/admin/categories", perm: "catalog:read" },
      { label: "Brands", href: "/admin/brands", perm: "catalog:read" },
      { label: "Inventory", href: "/admin/inventory", perm: "inventory:read" },
      {
        label: "Stock-in",
        href: "/admin/inventory/stock-in",
        perm: "inventory:write",
      },
      {
        label: "Ledger",
        href: "/admin/inventory/ledger",
        perm: "inventory:read",
      },
      {
        label: "Stock counts",
        href: "/admin/inventory/counts",
        perm: "inventory:read",
      },
      {
        label: "Purchasing",
        href: "/admin/purchasing",
        perm: "inventory:read",
      },
    ],
  },
  {
    group: "Money",
    items: [
      {
        label: "P&L statement",
        href: "/admin/finance/pnl",
        perm: "finance:read",
      },
      {
        label: "Expenses",
        href: "/admin/finance/expenses",
        perm: "finance:read",
      },
      {
        label: "Profit by",
        href: "/admin/finance/profit-by",
        perm: "finance:read",
      },
      {
        label: "GST summary",
        href: "/admin/finance/gst",
        perm: "finance:read",
      },
      {
        label: "Valuation",
        href: "/admin/finance/valuation",
        perm: "finance:read",
      },
      { label: "Coupons", href: "/admin/coupons", perm: "coupons:write" },
    ],
  },
  {
    group: "Content",
    items: [
      { label: "CMS & pages", href: "/admin/content", perm: "cms:write" },
      { label: "Reviews", href: "/admin/reviews", perm: "catalog:write" },
      {
        label: "Shipping & PINs",
        href: "/admin/shipping",
        perm: "settings:manage",
      },
    ],
  },
  {
    group: "Admin",
    items: [
      { label: "Staff & roles", href: "/admin/staff", perm: "staff:manage" },
      { label: "Settings", href: "/admin/settings", perm: "settings:manage" },
      { label: "Audit log", href: "/admin/audit-log", perm: "audit:read" },
      {
        label: "System & backups",
        href: "/admin/system",
        perm: "settings:manage",
      },
    ],
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const [cmdQuery, setCmdQuery] = React.useState("");
  const [notifOpen, setNotifOpen] = React.useState(false);

  const meQuery = useQuery({
    queryKey: ["admin-me"],
    queryFn: async () => {
      const res = await apiFetch<{
        user: MeResponse["user"] | null;
        csrfToken: string | null;
      }>("/api/v1/auth/session");
      setClientCsrfToken(res.csrfToken);
      return res.user;
    },
    retry: false,
  });

  const notifQuery = useQuery({
    queryKey: ["admin-notifications"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          title: string;
          body: string | null;
          link: string | null;
          is_read: number;
        }>;
        unreadCount: number;
      }>("/api/v1/admin/notifications"),
    enabled: Boolean(meQuery.data && isStaffRole(meQuery.data.role)),
    refetchInterval: 30_000,
  });

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (meQuery.isLoading) {
    return (
      <main
        id="main-content"
        className="min-h-screen bg-fog p-8 text-[14px] text-pewter"
      >
        <h1 className="sr-only">Admin</h1>
        Loading admin...
      </main>
    );
  }

  if (meQuery.isError || !meQuery.data) {
    return (
      <main
        id="main-content"
        className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 text-center"
      >
        <h1 className="font-display text-[32px] font-normal text-ink">
          Page not found
        </h1>
        <p className="mt-2 text-[14px] text-pewter">
          Sign in to access your account.
        </p>
        <div className="mt-6 flex gap-3">
          <Link
            href={`/sign-in?returnTo=${encodeURIComponent(pathname || "/admin")}`}
          >
            <Button>Continue with Google</Button>
          </Link>
          <Link href="/">
            <Button variant="secondary">Return to store</Button>
          </Link>
        </div>
      </main>
    );
  }

  const user = meQuery.data;
  if (!isStaffRole(user.role)) {
    return (
      <main
        id="main-content"
        className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 text-center"
      >
        <h1 className="font-display text-[32px] font-normal text-ink">
          You don&apos;t have access
        </h1>
        <p className="mt-2 text-[14px] text-pewter">
          Ask the owner to invite your Google email ({user.email}) with a staff
          role.
        </p>
        <div className="mt-6">
          <Link href="/">
            <Button variant="secondary">Back to storefront</Button>
          </Link>
        </div>
      </main>
    );
  }

  const unreadCount = notifQuery.data?.unreadCount ?? 0;

  return (
    <div className="flex min-h-screen bg-fog text-[14px] leading-[20px] text-graphite">
      {/* Desktop Sidebar (240 px) */}
      <aside className="hidden w-[240px] shrink-0 border-r border-mist bg-paper lg:flex lg:flex-col">
        <div className="border-b border-mist px-5 py-4">
          <Link href="/admin" className="block">
            <img
              src="/brand/sw-wordmark.svg"
              alt="Stylish World"
              className="h-[26px] w-auto"
            />
          </Link>
          <p className="mt-1 text-[11px] capitalize text-pewter">
            {user.role} console
          </p>
        </div>

        <nav
          aria-label="Admin navigation"
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        >
          {ADMIN_NAV.map((grp) => {
            const visibleItems = grp.items.filter((i) =>
              hasPermission(user.role, i.perm),
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={grp.group}>
                <p className="mb-1.5 px-3 text-[12px] font-medium text-pewter">
                  {grp.group}
                </p>
                <ul className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const active =
                      item.href === "/admin"
                        ? pathname === "/admin"
                        : pathname === item.href ||
                          pathname.startsWith(`${item.href}/`);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={`flex min-h-[38px] items-center px-3 text-[14px] transition-colors ${
                            active
                              ? "border-l-2 border-ink font-medium text-ink"
                              : "border-l-2 border-transparent text-graphite hover:bg-fog hover:text-ink"
                          }`}
                        >
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-mist p-3">
          <Link
            href="/"
            className="block px-3 py-2 text-[13px] text-pewter hover:text-ink"
          >
            ← View storefront
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        <header className="sticky top-0 z-20 flex h-[56px] items-center justify-between border-b border-mist bg-paper px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="font-medium text-ink lg:hidden">SW Admin</span>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-control border border-mist bg-fog px-3 text-[13px] text-pewter hover:border-ink hover:text-ink"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search orders, products…</span>
              <kbd className="hidden rounded border border-mist bg-paper px-1.5 text-[11px] sm:inline-flex">
                <Command className="mr-0.5 h-3 w-3" />K
              </kbd>
            </button>
          </div>

          <div className="relative flex items-center gap-3">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative flex h-[44px] w-[44px] items-center justify-center text-ink hover:bg-fog"
            >
              <Bell className="h-4 w-4 stroke-[1.5]" />
              {unreadCount > 0 ? (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brick" />
              ) : null}
            </button>

            <span className="hidden text-[13px] text-pewter sm:inline">
              {user.name ?? user.email}
            </span>

            {notifOpen ? (
              <div className="absolute right-0 top-12 z-40 w-[320px] border border-mist bg-paper p-4 shadow-overlay">
                <div className="mb-2 flex items-center justify-between border-b border-mist pb-2">
                  <span className="font-medium text-ink">Alerts</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch("/api/v1/admin/notifications/read-all", {
                        method: "POST",
                      });
                      await notifQuery.refetch();
                    }}
                    className="text-[12px] text-pewter underline"
                  >
                    Mark all read
                  </button>
                </div>
                <ul className="max-h-72 divide-y divide-mist overflow-y-auto">
                  {(notifQuery.data?.items ?? []).length === 0 ? (
                    <li className="py-4 text-center text-[13px] text-pewter">
                      All caught up.
                    </li>
                  ) : (
                    (notifQuery.data?.items ?? []).map((n) => (
                      <li key={n.id} className="py-2.5 text-[13px]">
                        <Link
                          href={n.link ?? "/admin"}
                          onClick={() => setNotifOpen(false)}
                          className={`block ${n.is_read === 0 ? "font-medium text-ink" : "text-pewter"}`}
                        >
                          {n.title}
                        </Link>
                        {n.body ? (
                          <p className="text-[12px] text-pewter">{n.body}</p>
                        ) : null}
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ) : null}
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 lg:p-8">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar (UI_UX §7.2) */}
      <nav
        aria-label="Mobile admin tabs"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-mist bg-paper lg:hidden"
      >
        {[
          { label: "Home", href: "/admin", Icon: LayoutDashboard },
          { label: "Orders", href: "/admin/orders", Icon: ShoppingCart },
          { label: "Products", href: "/admin/products", Icon: Package },
          { label: "Stock", href: "/admin/inventory", Icon: Boxes },
          { label: "Ops", href: "/admin/ops", Icon: CheckSquare },
        ].map(({ label, href, Icon }) => (
          <Link
            key={href}
            href={href}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] ${
              pathname === href ? "font-medium text-ink" : "text-pewter"
            }`}
          >
            <Icon className="h-4 w-4 stroke-[1.5]" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>

      {/* Command Palette */}
      <Modal open={cmdOpen} onOpenChange={setCmdOpen} title="Quick jump">
        <div className="space-y-4">
          <input
            type="search"
            autoFocus
            value={cmdQuery}
            onChange={(e) => setCmdQuery(e.target.value)}
            placeholder="Jump to order number, product, or admin screen…"
            className="h-[44px] w-full rounded-control border border-mist px-3 text-[14px] focus:border-ink focus:outline-none"
          />
          <div className="flex flex-col gap-1">
            {ADMIN_NAV.flatMap((g) => g.items)
              .filter(
                (i) =>
                  hasPermission(user.role, i.perm) &&
                  i.label.toLowerCase().includes(cmdQuery.toLowerCase()),
              )
              .slice(0, 8)
              .map((i) => (
                <button
                  key={i.href}
                  type="button"
                  onClick={() => {
                    setCmdOpen(false);
                    router.push(i.href);
                  }}
                  className="flex min-h-[40px] items-center justify-between px-3 text-left hover:bg-fog"
                >
                  <span className="text-ink">{i.label}</span>
                  <span className="text-[12px] text-pewter">{i.href}</span>
                </button>
              ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
