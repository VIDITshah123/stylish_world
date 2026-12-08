"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  category_name: string;
  brand_name: string | null;
  status: string;
  variant_count: number;
  available_stock: number;
  missing_cost_count?: number;
  image_url: string | null;
}

export default function AdminProductsPage() {
  const { showToast } = useToast();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [deleting, setDeleting] = React.useState<AdminProductRow | null>(null);

  const q = useQuery({
    queryKey: ["admin-products", search, statusFilter],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (search) sp.set("search", search);
      if (statusFilter) sp.set("status", statusFilter);
      return apiFetch<{ items: AdminProductRow[] }>(
        `/api/v1/admin/products?${sp.toString()}`,
      );
    },
  });

  const handleToggleStatus = async (p: AdminProductRow) => {
    const nextStatus = p.status === "active" ? "archived" : "active";
    try {
      await apiFetch(`/api/v1/admin/products/${p.id}`, {
        method: "PATCH",
        json: { status: nextStatus },
      });
      showToast({ message: `Product marked ${nextStatus}` });
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to update product",
        isError: true,
      });
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      const res = await apiFetch<{ archived: boolean; deleted: boolean }>(
        `/api/v1/admin/products/${deleting.id}`,
        { method: "DELETE" },
      );
      setDeleting(null);
      showToast({
        message: res.deleted
          ? "Product permanently deleted"
          : "Product archived (order/stock history preserved)",
      });
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to delete product",
        isError: true,
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[22px] font-medium text-ink">Products</h1>
        <div className="flex gap-2">
          <a
            href="/api/v1/admin/products/export"
            className="inline-flex min-h-[44px] items-center rounded-control border border-mist bg-paper px-4 text-[13px] font-medium text-ink hover:border-ink"
          >
            Export CSV
          </a>
          <Link href="/admin/products/new">
            <Button>New product</Button>
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border border-mist bg-paper p-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search product name or slug..."
          className="h-[40px] w-full max-w-[320px] rounded-control border border-mist bg-canvas px-3 text-[13px] text-ink focus:border-ink focus:outline-none"
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-[40px] rounded-control border border-mist bg-canvas px-3 text-[13px] text-ink"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-mist text-[12px] text-pewter">
              <th className="px-4 py-3 font-medium">Product</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Variants</th>
              <th className="px-4 py-3 text-right font-medium">Available</th>
              <th className="px-4 py-3 font-medium">Cost status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((p) => (
              <tr key={p.id} className="h-[52px] hover:bg-fog">
                <td className="px-4 py-2">
                  <Link
                    href={`/admin/products/${p.id}`}
                    className="flex items-center gap-3 font-medium text-ink hover:underline"
                  >
                    <img
                      src={p.image_url ?? "/api/v1/media/placeholder/clothing"}
                      alt=""
                      className="h-10 w-8 bg-fog object-cover"
                    />
                    <span>{p.name}</span>
                  </Link>
                </td>
                <td className="px-4 text-graphite">{p.category_name}</td>
                <td className="px-4">
                  <Badge
                    tone={
                      p.status === "active"
                        ? "sage"
                        : p.status === "draft"
                          ? "ochre"
                          : "neutral"
                    }
                  >
                    {p.status}
                  </Badge>
                </td>
                <td className="px-4 text-right tabular-nums">
                  {p.variant_count}
                </td>
                <td className="px-4 text-right tabular-nums">
                  {p.available_stock}
                </td>
                <td className="px-4">
                  {p.missing_cost_count && p.missing_cost_count > 0 ? (
                    <Badge tone="ochre">
                      {p.missing_cost_count} missing cost
                    </Badge>
                  ) : (
                    <Badge tone="sage">Complete</Badge>
                  )}
                </td>
                <td className="px-4 text-right">
                  <div className="inline-flex items-center gap-2">
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="rounded-control px-2.5 py-1.5 text-[12px] font-medium text-ink hover:bg-fog"
                    >
                      Edit
                    </Link>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleToggleStatus(p)}
                    >
                      {p.status === "active" ? "Archive" : "Publish"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setDeleting(p)}
                    >
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete product"
      >
        <p className="text-[14px] text-graphite">
          Remove <strong>{deleting?.name}</strong>? If this product has order or
          inventory movement history, it will be safely archived instead of hard
          deleted.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete}>
            Confirm delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}
