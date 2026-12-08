"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function NewProductPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [brandId, setBrandId] = React.useState("");
  const [shortDescription, setShortDescription] = React.useState("");
  const [hsnCode, setHsnCode] = React.useState("6205");
  const [taxRateBp, setTaxRateBp] = React.useState("1200");
  const [saving, setSaving] = React.useState(false);

  const cats = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () =>
      apiFetch<{ items: Array<{ id: string; name: string }> }>(
        "/api/v1/admin/categories",
      ),
  });
  const brands = useQuery({
    queryKey: ["admin-brands"],
    queryFn: () =>
      apiFetch<{ items: Array<{ id: string; name: string }> }>(
        "/api/v1/admin/brands",
      ),
  });

  React.useEffect(() => {
    if (!categoryId && cats.data?.items[0])
      setCategoryId(cats.data.items[0].id);
  }, [cats.data, categoryId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ id: string }>("/api/v1/admin/products", {
        method: "POST",
        json: {
          categoryId,
          brandId: brandId || null,
          name,
          slug:
            slug ||
            name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, ""),
          shortDescription: shortDescription || null,
          hsnCode,
          taxRateBp: Number(taxRateBp) || 1800,
          optionNames: ["Size"],
          status: "draft",
        },
      });
      showToast({ message: "Product draft created" });
      router.push(`/admin/products/${res.id}`);
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to create product",
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[640px] space-y-6">
      <h1 className="text-[22px] font-medium text-ink">New product</h1>
      <form
        onSubmit={handleSubmit}
        className="space-y-4 border border-mist bg-paper p-6"
      >
        <Input
          label="Product name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slug) {
              setSlug(
                e.target.value
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-|-$/g, ""),
              );
            }
          }}
          required
        />
        <Input
          label="URL slug"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={(cats.data?.items ?? []).map((c) => ({
              value: c.id,
              label: c.name,
            }))}
          />
          <Select
            label="Brand"
            value={brandId}
            onChange={(e) => setBrandId(e.target.value)}
            options={[
              { value: "", label: "None" },
              ...(brands.data?.items ?? []).map((b) => ({
                value: b.id,
                label: b.name,
              })),
            ]}
          />
        </div>
        <Input
          label="Short description"
          value={shortDescription}
          onChange={(e) => setShortDescription(e.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="HSN code"
            value={hsnCode}
            onChange={(e) => setHsnCode(e.target.value)}
          />
          <Select
            label="GST rate"
            value={taxRateBp}
            onChange={(e) => setTaxRateBp(e.target.value)}
            options={[
              { value: "500", label: "5%" },
              { value: "1200", label: "12%" },
              { value: "1800", label: "18%" },
              { value: "2800", label: "28%" },
            ]}
          />
        </div>
        <Button type="submit" loading={saving}>
          Create draft &amp; continue
        </Button>
      </form>
    </div>
  );
}
