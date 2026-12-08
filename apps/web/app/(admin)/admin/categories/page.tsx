"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  family: "clothing" | "shoes" | "watches" | "perfumes" | "other";
  sort_order: number;
  is_active: number;
}

export default function AdminCategoriesPage() {
  const { showToast } = useToast();
  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [family, setFamily] = React.useState<CategoryRow["family"]>("clothing");

  const [editing, setEditing] = React.useState<CategoryRow | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editSlug, setEditSlug] = React.useState("");
  const [editFamily, setEditFamily] =
    React.useState<CategoryRow["family"]>("clothing");
  const [editSortOrder, setEditSortOrder] = React.useState("1");
  const [editActive, setEditActive] = React.useState(true);
  const [deleting, setDeleting] = React.useState<CategoryRow | null>(null);

  const q = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () =>
      apiFetch<{ items: CategoryRow[] }>("/api/v1/admin/categories"),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/categories", {
        method: "POST",
        json: { name, slug, family },
      });
      setName("");
      setSlug("");
      showToast({ message: "Category created" });
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to create category",
        isError: true,
      });
    }
  };

  const openEdit = (c: CategoryRow) => {
    setEditing(c);
    setEditName(c.name);
    setEditSlug(c.slug);
    setEditFamily(c.family);
    setEditSortOrder(String(c.sort_order ?? 0));
    setEditActive(c.is_active === 1);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiFetch(`/api/v1/admin/categories/${editing.id}`, {
        method: "PATCH",
        json: {
          name: editName,
          slug: editSlug,
          family: editFamily,
          sortOrder: Number(editSortOrder) || 0,
          isActive: editActive,
        },
      });
      setEditing(null);
      showToast({ message: "Category updated" });
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to update category",
        isError: true,
      });
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await apiFetch(`/api/v1/admin/categories/${deleting.id}`, {
        method: "DELETE",
      });
      setDeleting(null);
      showToast({ message: "Category deleted" });
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to delete category",
        isError: true,
      });
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-[22px] font-medium text-ink">Categories</h1>
      <form
        onSubmit={handleCreate}
        className="grid gap-3 border border-mist bg-paper p-5 sm:grid-cols-4 sm:items-end"
      >
        <Input
          label="Name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSlug(
              e.target.value
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, ""),
            );
          }}
          required
        />
        <Input
          label="Slug"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          required
        />
        <Select
          label="Product family"
          value={family}
          onChange={(e) => setFamily(e.target.value as CategoryRow["family"])}
          options={[
            { value: "clothing", label: "Clothing" },
            { value: "shoes", label: "Shoes" },
            { value: "watches", label: "Watches" },
            { value: "perfumes", label: "Perfumes" },
            { value: "other", label: "Other" },
          ]}
        />
        <Button type="submit">Add category</Button>
      </form>

      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Family</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((c) => (
              <tr key={c.id} className="h-[46px]">
                <td className="px-4 font-medium text-ink">{c.name}</td>
                <td className="px-4 text-pewter">{c.slug}</td>
                <td className="px-4 capitalize">{c.family}</td>
                <td className="px-4">
                  <Badge tone={c.is_active ? "sage" : "neutral"}>
                    {c.is_active ? "Active" : "Hidden"}
                  </Badge>
                </td>
                <td className="px-4 text-right">
                  <div className="inline-flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openEdit(c)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setDeleting(c)}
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
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        title={`Edit category: ${editing?.name ?? ""}`}
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <Input
            label="Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />
          <Input
            label="Slug"
            value={editSlug}
            onChange={(e) => setEditSlug(e.target.value)}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Product family"
              value={editFamily}
              onChange={(e) =>
                setEditFamily(e.target.value as CategoryRow["family"])
              }
              options={[
                { value: "clothing", label: "Clothing" },
                { value: "shoes", label: "Shoes" },
                { value: "watches", label: "Watches" },
                { value: "perfumes", label: "Perfumes" },
                { value: "other", label: "Other" },
              ]}
            />
            <Input
              label="Sort order"
              type="number"
              value={editSortOrder}
              onChange={(e) => setEditSortOrder(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
            />
            Visible on storefront
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Save changes</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete category"
      >
        <p className="text-[14px] text-graphite">
          Delete <strong>{deleting?.name}</strong>? Categories with attached
          products cannot be deleted until products are moved.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete}>
            Delete category
          </Button>
        </div>
      </Modal>
    </div>
  );
}
