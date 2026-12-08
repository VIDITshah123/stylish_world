"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Check, AlertTriangle } from "lucide-react";
import { formatInr } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

interface VariantRow {
  id: string;
  sku: string;
  optionValues: Record<string, string>;
  mrp_paise: number;
  price_paise: number;
  cost_paise?: number | null;
  low_stock_threshold: number;
  is_active: number;
  on_hand: number;
}

export default function AdminProductEditorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();

  const q = useQuery({
    queryKey: ["admin-product", id],
    queryFn: () =>
      apiFetch<{
        product: {
          id: string;
          category_id: string;
          brand_id: string | null;
          name: string;
          slug: string;
          short_description: string | null;
          description: string | null;
          status: "draft" | "active" | "archived";
          hsn_code: string | null;
          tax_rate_bp: number;
          shipping_class: "standard" | "fragile" | "restricted";
          returnable: number;
          return_window_days: number | null;
          country_of_origin: string | null;
          warranty_months: number | null;
          seo_title: string | null;
          seo_description: string | null;
          updated_at: string;
        };
        variants: VariantRow[];
        images: Array<{ id: string; url: string; alt: string | null }>;
      }>(`/api/v1/admin/products/${id}`),
  });

  const catsQ = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () =>
      apiFetch<{ items: Array<{ id: string; name: string }> }>(
        "/api/v1/admin/categories",
      ),
  });

  const brandsQ = useQuery({
    queryKey: ["admin-brands"],
    queryFn: () =>
      apiFetch<{ items: Array<{ id: string; name: string }> }>(
        "/api/v1/admin/brands",
      ),
  });

  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [brandId, setBrandId] = React.useState("");
  const [shortDesc, setShortDesc] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [hsnCode, setHsnCode] = React.useState("");
  const [taxRateBp, setTaxRateBp] = React.useState("1800");
  const [shippingClass, setShippingClass] = React.useState<
    "standard" | "fragile" | "restricted"
  >("standard");
  const [returnable, setReturnable] = React.useState(true);
  const [returnWindowDays, setReturnWindowDays] = React.useState("7");
  const [countryOfOrigin, setCountryOfOrigin] = React.useState("India");
  const [warrantyMonths, setWarrantyMonths] = React.useState("");
  const [seoTitle, setSeoTitle] = React.useState("");
  const [seoDescription, setSeoDescription] = React.useState("");

  // New variant form
  const [newSku, setNewSku] = React.useState("");
  const [newSize, setNewSize] = React.useState("M");
  const [newColour, setNewColour] = React.useState("");
  const [newMrp, setNewMrp] = React.useState("2999");
  const [newPrice, setNewPrice] = React.useState("2499");
  const [newCost, setNewCost] = React.useState("1100");

  // Edit variant modal
  const [editingVariant, setEditingVariant] = React.useState<VariantRow | null>(
    null,
  );
  const [evSku, setEvSku] = React.useState("");
  const [evOptionsJson, setEvOptionsJson] = React.useState("");
  const [evMrp, setEvMrp] = React.useState("");
  const [evPrice, setEvPrice] = React.useState("");
  const [evCost, setEvCost] = React.useState("");
  const [evThreshold, setEvThreshold] = React.useState("3");
  const [evActive, setEvActive] = React.useState(true);

  // Add image URL & confirm delete product
  const [imageUrlInput, setImageUrlInput] = React.useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);

  // Inline pricing state
  const [priceDrafts, setPriceDrafts] = React.useState<
    Record<string, { mrp: string; price: string; cost: string }>
  >({});

  React.useEffect(() => {
    if (q.data?.product) {
      const p = q.data.product;
      setName(p.name);
      setSlug(p.slug);
      setCategoryId(p.category_id);
      setBrandId(p.brand_id ?? "");
      setShortDesc(p.short_description ?? "");
      setDescription(p.description ?? "");
      setHsnCode(p.hsn_code ?? "");
      setTaxRateBp(String(p.tax_rate_bp));
      setShippingClass(p.shipping_class);
      setReturnable(p.returnable === 1);
      setReturnWindowDays(
        p.return_window_days != null ? String(p.return_window_days) : "7",
      );
      setCountryOfOrigin(p.country_of_origin ?? "");
      setWarrantyMonths(
        p.warranty_months != null ? String(p.warranty_months) : "",
      );
      setSeoTitle(p.seo_title ?? "");
      setSeoDescription(p.seo_description ?? "");
    }
    if (q.data?.variants) {
      const next: Record<string, { mrp: string; price: string; cost: string }> =
        {};
      for (const v of q.data.variants) {
        next[v.id] = {
          mrp: String(v.mrp_paise / 100),
          price: String(v.price_paise / 100),
          cost: v.cost_paise != null ? String(v.cost_paise / 100) : "",
        };
      }
      setPriceDrafts(next);
    }
  }, [q.data]);

  if (!q.data) return <p className="text-pewter">Loading product...</p>;
  const { product, variants, images } = q.data;

  const savePatch = async (
    patch: Record<string, unknown>,
    toastLabel = "Product updated",
  ) => {
    try {
      await apiFetch(`/api/v1/admin/products/${id}`, {
        method: "PATCH",
        headers: { "If-Match": product.updated_at },
        json: patch,
      });
      showToast({ message: toastLabel });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to save product",
        isError: true,
      });
    }
  };

  const handleDeleteProduct = async () => {
    try {
      const res = await apiFetch<{ deleted: boolean; archived: boolean }>(
        `/api/v1/admin/products/${id}`,
        { method: "DELETE" },
      );
      setConfirmDeleteOpen(false);
      if (res.deleted) {
        showToast({ message: "Product permanently deleted" });
        router.push("/admin/products");
      } else {
        showToast({
          message: "Product archived (order/stock history preserved)",
        });
        await q.refetch();
      }
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to delete product",
        isError: true,
      });
    }
  };

  const handleAddVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const optionValues: Record<string, string> = {};
      if (newSize.trim()) optionValues.Size = newSize.trim();
      if (newColour.trim()) optionValues.Colour = newColour.trim();
      await apiFetch(`/api/v1/admin/products/${id}/variants`, {
        method: "POST",
        json: {
          sku: newSku,
          optionValues:
            Object.keys(optionValues).length > 0
              ? optionValues
              : { Size: "One Size" },
          mrpPaise: Math.round(Number(newMrp) * 100),
          pricePaise: Math.round(Number(newPrice) * 100),
          costPaise: newCost ? Math.round(Number(newCost) * 100) : null,
        },
      });
      setNewSku("");
      showToast({ message: "Variant added" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to add variant",
        isError: true,
      });
    }
  };

  const openVariantEdit = (v: VariantRow) => {
    setEditingVariant(v);
    setEvSku(v.sku);
    setEvOptionsJson(JSON.stringify(v.optionValues));
    setEvMrp(String(v.mrp_paise / 100));
    setEvPrice(String(v.price_paise / 100));
    setEvCost(v.cost_paise != null ? String(v.cost_paise / 100) : "");
    setEvThreshold(String(v.low_stock_threshold ?? 3));
    setEvActive(v.is_active !== 0);
  };

  const handleUpdateVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVariant) return;
    try {
      let parsedOptions: Record<string, string> | undefined;
      try {
        parsedOptions = JSON.parse(evOptionsJson) as Record<string, string>;
      } catch {
        throw new Error('Options must be valid JSON (e.g. {"Size":"L"})');
      }
      await apiFetch(`/api/v1/admin/variants/${editingVariant.id}`, {
        method: "PATCH",
        json: {
          sku: evSku,
          optionValues: parsedOptions,
          mrpPaise: Math.round(Number(evMrp) * 100),
          pricePaise: Math.round(Number(evPrice) * 100),
          costPaise: evCost ? Math.round(Number(evCost) * 100) : null,
          lowStockThreshold: Number(evThreshold) || 3,
          isActive: evActive,
        },
      });
      setEditingVariant(null);
      showToast({ message: "Variant updated" });
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to update variant",
        isError: true,
      });
    }
  };

  const handleDeleteVariant = async (v: VariantRow) => {
    try {
      const res = await apiFetch<{ deleted: boolean; deactivated: boolean }>(
        `/api/v1/admin/variants/${v.id}`,
        { method: "DELETE" },
      );
      showToast({
        message: res.deleted
          ? `Variant ${v.sku} deleted`
          : `Variant ${v.sku} deactivated (used in past orders)`,
      });
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to delete variant",
        isError: true,
      });
    }
  };

  const handleSaveInlinePrice = async (variantId: string) => {
    const draft = priceDrafts[variantId];
    if (!draft) return;
    try {
      await apiFetch(`/api/v1/admin/variants/${variantId}`, {
        method: "PATCH",
        json: {
          mrpPaise: Math.round(Number(draft.mrp) * 100),
          pricePaise: Math.round(Number(draft.price) * 100),
          costPaise: draft.cost ? Math.round(Number(draft.cost) * 100) : null,
        },
      });
      showToast({ message: "Pricing updated" });
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to update pricing",
        isError: true,
      });
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    try {
      const uploaded = await apiFetch<{ media: { baseUrl: string } }>(
        "/api/v1/admin/media/upload",
        {
          method: "POST",
          body: fd,
        },
      );
      await apiFetch(`/api/v1/admin/products/${id}/images`, {
        method: "POST",
        json: { url: uploaded.media.baseUrl, alt: product.name },
      });
      showToast({ message: "Image uploaded & optimized" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Upload failed",
        isError: true,
      });
    }
  };

  const handleAddImageUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrlInput.trim()) return;
    try {
      await apiFetch(`/api/v1/admin/products/${id}/images`, {
        method: "POST",
        json: { url: imageUrlInput.trim(), alt: product.name },
      });
      setImageUrlInput("");
      showToast({ message: "Image linked" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Failed to add image URL",
        isError: true,
      });
    }
  };

  const handleMakePrimaryImage = async (imgId: string) => {
    const ordered = [
      imgId,
      ...images.filter((i) => i.id !== imgId).map((i) => i.id),
    ];
    await apiFetch("/api/v1/admin/images/reorder", {
      method: "PATCH",
      json: { imageIds: ordered },
    });
    showToast({ message: "Primary image updated" });
    await q.refetch();
  };

  const handleDeleteImage = async (imgId: string) => {
    await apiFetch(`/api/v1/admin/products/${id}/images/${imgId}`, {
      method: "DELETE",
    });
    showToast({ message: "Image removed" });
    await q.refetch();
  };

  const readiness = [
    { label: "Images added", ok: images.length > 0 },
    { label: "Variants & price set", ok: variants.length > 0 },
    {
      label: "Cost price set on all variants",
      ok: variants.length > 0 && variants.every((v) => v.cost_paise !== null),
    },
    { label: "HSN & GST configured", ok: Boolean(product.hsn_code) },
    { label: "Opening stock entered", ok: variants.some((v) => v.on_hand > 0) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border border-mist bg-paper p-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[22px] font-medium text-ink">{product.name}</h1>
            <Badge tone={product.status === "active" ? "sage" : "ochre"}>
              {product.status}
            </Badge>
          </div>
          <p className="text-[12px] text-pewter">/p/{product.slug}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {product.status !== "active" ? (
            <Button
              onClick={() =>
                void savePatch({ status: "active" }, "Product published")
              }
            >
              Publish
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={() =>
                void savePatch({ status: "archived" }, "Product archived")
              }
            >
              Archive
            </Button>
          )}
          <Button
            variant="destructive"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            Delete
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="border border-mist bg-paper p-5 lg:col-span-9">
          <Tabs defaultValue="details">
            <TabsList>
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="variants">Variants</TabsTrigger>
              <TabsTrigger value="media">Media</TabsTrigger>
              <TabsTrigger value="pricing">Pricing &amp; cost</TabsTrigger>
              <TabsTrigger value="tax">Tax &amp; shipping</TabsTrigger>
              <TabsTrigger value="seo">SEO</TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="space-y-4 pt-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <Input
                  label="Slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                />
                <Select
                  label="Category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  options={(catsQ.data?.items ?? []).map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                />
                <Select
                  label="Brand"
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value)}
                  options={[
                    { value: "", label: "No brand" },
                    ...(brandsQ.data?.items ?? []).map((b) => ({
                      value: b.id,
                      label: b.name,
                    })),
                  ]}
                />
              </div>
              <Input
                label="Short description"
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
              />
              <label className="block text-[14px] font-medium text-graphite">
                Full description
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-control border border-mist bg-canvas p-3 text-[13px] text-ink"
                />
              </label>
              <Button
                onClick={() =>
                  void savePatch({
                    name,
                    slug,
                    categoryId,
                    brandId: brandId || null,
                    shortDescription: shortDesc || null,
                    description: description || null,
                  })
                }
              >
                Save details
              </Button>
            </TabsContent>

            <TabsContent value="variants" className="space-y-5 pt-5">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] tabular-nums">
                  <thead>
                    <tr className="border-b border-mist text-pewter">
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3">Options</th>
                      <th className="py-2 pr-3 text-right">MRP</th>
                      <th className="py-2 pr-3 text-right">Price</th>
                      <th className="py-2 pr-3 text-right">Cost</th>
                      <th className="py-2 pr-3 text-right">On hand</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mist">
                    {variants.map((v) => (
                      <tr key={v.id}>
                        <td className="py-2 pr-3 font-medium text-ink">
                          {v.sku}
                          {v.is_active === 0 ? (
                            <span className="ml-2 text-[11px] text-pewter">
                              (inactive)
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2 pr-3">
                          {Object.entries(v.optionValues)
                            .map(([k, val]) => `${k}: ${val}`)
                            .join(" / ") || "—"}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          {formatInr(v.mrp_paise)}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          {formatInr(v.price_paise)}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          {v.cost_paise !== null && v.cost_paise !== undefined
                            ? formatInr(v.cost_paise)
                            : "Missing"}
                        </td>
                        <td className="py-2 pr-3 text-right">{v.on_hand}</td>
                        <td className="py-2 text-right">
                          <div className="inline-flex gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openVariantEdit(v)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => void handleDeleteVariant(v)}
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

              <form
                onSubmit={handleAddVariant}
                className="grid gap-3 border-t border-mist pt-4 sm:grid-cols-6"
              >
                <Input
                  label="SKU"
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  required
                />
                <Input
                  label="Size"
                  value={newSize}
                  onChange={(e) => setNewSize(e.target.value)}
                />
                <Input
                  label="Colour"
                  placeholder="Optional"
                  value={newColour}
                  onChange={(e) => setNewColour(e.target.value)}
                />
                <Input
                  label="MRP (₹)"
                  value={newMrp}
                  onChange={(e) => setNewMrp(e.target.value)}
                  required
                />
                <Input
                  label="Price (₹)"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  required
                />
                <Input
                  label="Cost (₹)"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                />
                <div className="sm:col-span-6">
                  <Button type="submit" variant="secondary" size="sm">
                    Add variant
                  </Button>
                </div>
              </form>
            </TabsContent>

            <TabsContent value="media" className="space-y-4 pt-5">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="space-y-2 border border-mist bg-fog p-2"
                  >
                    <div className="aspect-[4/5] bg-paper">
                      <img
                        src={img.url}
                        alt={img.alt ?? product.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      {idx === 0 ? (
                        <Badge tone="sage">Primary</Badge>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleMakePrimaryImage(img.id)}
                          className="text-[12px] text-ink underline"
                        >
                          Make primary
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteImage(img.id)}
                        className="text-[12px] text-brick underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-end gap-4 border-t border-mist pt-4">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center rounded-control border border-ink px-4 text-[14px] font-medium text-ink hover:bg-fog">
                  Upload image file
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
                <form
                  onSubmit={handleAddImageUrl}
                  className="flex flex-1 items-end gap-2"
                >
                  <div className="flex-1">
                    <Input
                      label="Or attach image URL"
                      placeholder="/api/v1/media/placeholder/shirt-1"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="secondary">
                    Add URL
                  </Button>
                </form>
              </div>
            </TabsContent>

            <TabsContent value="pricing" className="space-y-4 pt-5">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] tabular-nums">
                  <thead>
                    <tr className="border-b border-mist text-pewter">
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3">MRP (₹)</th>
                      <th className="py-2 pr-3">Selling Price (₹)</th>
                      <th className="py-2 pr-3">Unit Cost (₹)</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mist">
                    {variants.map((v) => {
                      const d = priceDrafts[v.id] ?? {
                        mrp: String(v.mrp_paise / 100),
                        price: String(v.price_paise / 100),
                        cost:
                          v.cost_paise != null
                            ? String(v.cost_paise / 100)
                            : "",
                      };
                      return (
                        <tr key={v.id}>
                          <td className="py-2 pr-3 font-medium text-ink">
                            {v.sku}
                          </td>
                          <td className="py-2 pr-3">
                            <input
                              aria-label={`MRP for ${v.sku}`}
                              type="number"
                              value={d.mrp}
                              onChange={(e) =>
                                setPriceDrafts((prev) => ({
                                  ...prev,
                                  [v.id]: { ...d, mrp: e.target.value },
                                }))
                              }
                              className="h-[36px] w-28 rounded-control border border-mist bg-canvas px-2"
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <input
                              aria-label={`Selling price for ${v.sku}`}
                              type="number"
                              value={d.price}
                              onChange={(e) =>
                                setPriceDrafts((prev) => ({
                                  ...prev,
                                  [v.id]: { ...d, price: e.target.value },
                                }))
                              }
                              className="h-[36px] w-28 rounded-control border border-mist bg-canvas px-2"
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <input
                              aria-label={`Unit cost for ${v.sku}`}
                              type="number"
                              placeholder="Missing"
                              value={d.cost}
                              onChange={(e) =>
                                setPriceDrafts((prev) => ({
                                  ...prev,
                                  [v.id]: { ...d, cost: e.target.value },
                                }))
                              }
                              className="h-[36px] w-28 rounded-control border border-mist bg-canvas px-2"
                            />
                          </td>
                          <td className="py-2 text-right">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => void handleSaveInlinePrice(v.id)}
                            >
                              Save
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            <TabsContent value="tax" className="space-y-4 pt-5">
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
                    { value: "0", label: "0%" },
                    { value: "500", label: "5%" },
                    { value: "1200", label: "12%" },
                    { value: "1800", label: "18%" },
                    { value: "2800", label: "28%" },
                  ]}
                />
                <Select
                  label="Shipping class"
                  value={shippingClass}
                  onChange={(e) =>
                    setShippingClass(e.target.value as typeof shippingClass)
                  }
                  options={[
                    { value: "standard", label: "Standard" },
                    { value: "fragile", label: "Fragile (Watches)" },
                    {
                      value: "restricted",
                      label: "Restricted (Perfumes / liquids)",
                    },
                  ]}
                />
                <Input
                  label="Country of origin"
                  value={countryOfOrigin}
                  onChange={(e) => setCountryOfOrigin(e.target.value)}
                />
                <Input
                  label="Return window (days)"
                  type="number"
                  min={0}
                  value={returnWindowDays}
                  onChange={(e) => setReturnWindowDays(e.target.value)}
                />
                <Input
                  label="Warranty (months)"
                  type="number"
                  min={0}
                  placeholder="Optional"
                  value={warrantyMonths}
                  onChange={(e) => setWarrantyMonths(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-[13px] text-ink">
                <input
                  type="checkbox"
                  checked={returnable}
                  onChange={(e) => setReturnable(e.target.checked)}
                />
                Eligible for customer returns
              </label>
              <Button
                onClick={() =>
                  void savePatch({
                    hsnCode: hsnCode || null,
                    taxRateBp: Number(taxRateBp),
                    shippingClass,
                    returnable,
                    returnWindowDays: returnWindowDays
                      ? Number(returnWindowDays)
                      : null,
                    countryOfOrigin: countryOfOrigin || null,
                    warrantyMonths: warrantyMonths
                      ? Number(warrantyMonths)
                      : null,
                  })
                }
              >
                Save tax &amp; shipping
              </Button>
            </TabsContent>

            <TabsContent value="seo" className="space-y-4 pt-5">
              <Input
                label="SEO title"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
              />
              <Input
                label="SEO description"
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
              />
              <Button
                onClick={() => void savePatch({ seoTitle, seoDescription })}
              >
                Save SEO
              </Button>
            </TabsContent>
          </Tabs>
        </div>

        {/* Readiness Checklist (UI_UX §7.6) */}
        <aside className="border border-mist bg-paper p-5 lg:col-span-3">
          <h2 className="mb-3 font-medium text-ink">Readiness</h2>
          <ul className="space-y-2.5 text-[13px]">
            {readiness.map((r) => (
              <li key={r.label} className="flex items-center gap-2">
                {r.ok ? (
                  <Check className="h-4 w-4 text-sage-deep" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-ochre" />
                )}
                <span className={r.ok ? "text-ink" : "text-pewter"}>
                  {r.label}
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <Modal
        open={Boolean(editingVariant)}
        onOpenChange={(o) => !o && setEditingVariant(null)}
        title={`Edit variant: ${editingVariant?.sku ?? ""}`}
      >
        <form onSubmit={handleUpdateVariant} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="SKU"
              value={evSku}
              onChange={(e) => setEvSku(e.target.value)}
              required
            />
            <Input
              label="Low-stock alert threshold"
              type="number"
              min={0}
              value={evThreshold}
              onChange={(e) => setEvThreshold(e.target.value)}
            />
            <Input
              label="MRP (₹)"
              type="number"
              min={0}
              value={evMrp}
              onChange={(e) => setEvMrp(e.target.value)}
              required
            />
            <Input
              label="Selling Price (₹)"
              type="number"
              min={0}
              value={evPrice}
              onChange={(e) => setEvPrice(e.target.value)}
              required
            />
            <Input
              label="Unit Cost (₹)"
              type="number"
              min={0}
              placeholder="Optional"
              value={evCost}
              onChange={(e) => setEvCost(e.target.value)}
            />
          </div>
          <Input
            label="Option values (JSON)"
            value={evOptionsJson}
            onChange={(e) => setEvOptionsJson(e.target.value)}
          />
          <label className="flex items-center gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={evActive}
              onChange={(e) => setEvActive(e.target.checked)}
            />
            Variant active on storefront
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditingVariant(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Save variant</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete product"
      >
        <p className="text-[14px] text-graphite">
          Delete <strong>{product.name}</strong>? If orders or inventory
          movements reference it, it will be archived safely.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => setConfirmDeleteOpen(false)}
          >
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDeleteProduct}>
            Confirm delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}
