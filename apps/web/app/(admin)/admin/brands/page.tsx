"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

interface BrandRow {
  id: string;
  name: string;
  slug: string;
}

export default function AdminBrandsPage() {
  const { showToast } = useToast();
  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [editing, setEditing] = React.useState<BrandRow | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editSlug, setEditSlug] = React.useState("");
  const [deleting, setDeleting] = React.useState<BrandRow | null>(null);

  const q = useQuery({
    queryKey: ["admin-brands"],
    queryFn: () => apiFetch<{ items: BrandRow[] }>("/api/v1/admin/brands"),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/brands", {
        method: "POST",
        json: { name, slug },
      });
      setName("");
      setSlug("");
      showToast({ message: "Brand created" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to create brand",
        isError: true,
      });
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiFetch(`/api/v1/admin/brands/${editing.id}`, {
        method: "PATCH",
        json: { name: editName, slug: editSlug },
      });
      setEditing(null);
      showToast({ message: "Brand updated" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to update brand",
        isError: true,
      });
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await apiFetch(`/api/v1/admin/brands/${deleting.id}`, {
        method: "DELETE",
      });
      setDeleting(null);
      showToast({ message: "Brand removed" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to delete brand",
        isError: true,
      });
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-[22px] font-medium text-ink">Brands</h1>
      <form
        onSubmit={handleCreate}
        className="grid gap-3 border border-mist bg-paper p-5 sm:grid-cols-3 sm:items-end"
      >
        <Input
          label="Brand name"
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
        <Button type="submit">Add brand</Button>
      </form>
      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3">Brand</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((b) => (
              <tr key={b.id} className="h-[46px]">
                <td className="px-4 font-medium text-ink">{b.name}</td>
                <td className="px-4 text-pewter">{b.slug}</td>
                <td className="px-4 text-right">
                  <div className="inline-flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditing(b);
                        setEditName(b.name);
                        setEditSlug(b.slug);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setDeleting(b)}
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
        title={`Edit brand: ${editing?.name ?? ""}`}
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <Input
            label="Brand name"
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
        title="Delete brand"
      >
        <p className="text-[14px] text-graphite">
          Delete <strong>{deleting?.name}</strong>? Products linked to this
          brand will keep all details and simply be unlinked from it.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete}>
            Delete brand
          </Button>
        </div>
      </Modal>
    </div>
  );
}
