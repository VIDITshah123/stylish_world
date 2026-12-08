"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { formatInr } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

interface CouponRow {
  id: string;
  code: string;
  type: "percent" | "fixed" | "free_shipping";
  value: number;
  max_discount_paise: number | null;
  min_subtotal_paise: number;
  usage_limit: number | null;
  per_user_limit: number;
  ends_at: string | null;
  is_active: number;
  redemptions_count: number;
  total_discount_paise: number;
}

export default function AdminCouponsPage() {
  const { showToast } = useToast();
  const [code, setCode] = React.useState("");
  const [type, setType] = React.useState<CouponRow["type"]>("percent");
  const [value, setValue] = React.useState("1000");
  const [minSub, setMinSub] = React.useState("1500");
  const [maxDisc, setMaxDisc] = React.useState("");

  const [editing, setEditing] = React.useState<CouponRow | null>(null);
  const [editCode, setEditCode] = React.useState("");
  const [editType, setEditType] = React.useState<CouponRow["type"]>("percent");
  const [editValue, setEditValue] = React.useState("");
  const [editMinSub, setEditMinSub] = React.useState("");
  const [editMaxDisc, setEditMaxDisc] = React.useState("");
  const [editUsageLimit, setEditUsageLimit] = React.useState("");
  const [editPerUser, setEditPerUser] = React.useState("1");
  const [editActive, setEditActive] = React.useState(true);

  const q = useQuery({
    queryKey: ["admin-coupons"],
    queryFn: () => apiFetch<{ items: CouponRow[] }>("/api/v1/admin/coupons"),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/coupons", {
        method: "POST",
        json: {
          code,
          type,
          value:
            type === "fixed"
              ? Math.round(Number(value) * 100)
              : type === "free_shipping"
                ? 0
                : Number(value),
          maxDiscountPaise: maxDisc ? Math.round(Number(maxDisc) * 100) : null,
          minSubtotalPaise: Math.round(Number(minSub) * 100),
          isActive: true,
        },
      });
      setCode("");
      setMaxDisc("");
      showToast({ message: "Coupon created" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to create coupon",
        isError: true,
      });
    }
  };

  const openEdit = (c: CouponRow) => {
    setEditing(c);
    setEditCode(c.code);
    setEditType(c.type);
    setEditValue(c.type === "fixed" ? String(c.value / 100) : String(c.value));
    setEditMinSub(String(c.min_subtotal_paise / 100));
    setEditMaxDisc(
      c.max_discount_paise != null ? String(c.max_discount_paise / 100) : "",
    );
    setEditUsageLimit(c.usage_limit != null ? String(c.usage_limit) : "");
    setEditPerUser(String(c.per_user_limit ?? 1));
    setEditActive(c.is_active === 1);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiFetch(`/api/v1/admin/coupons/${editing.id}`, {
        method: "PATCH",
        json: {
          code: editCode,
          type: editType,
          value:
            editType === "fixed"
              ? Math.round(Number(editValue) * 100)
              : editType === "free_shipping"
                ? 0
                : Number(editValue),
          maxDiscountPaise: editMaxDisc
            ? Math.round(Number(editMaxDisc) * 100)
            : null,
          minSubtotalPaise: Math.round(Number(editMinSub || 0) * 100),
          usageLimit: editUsageLimit ? Number(editUsageLimit) : null,
          perUserLimit: Number(editPerUser || 1),
          isActive: editActive,
        },
      });
      setEditing(null);
      showToast({ message: "Coupon updated" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to update coupon",
        isError: true,
      });
    }
  };

  const toggleActive = async (id: string, current: number) => {
    await apiFetch(`/api/v1/admin/coupons/${id}`, {
      method: "PATCH",
      json: { isActive: current === 0 },
    });
    await q.refetch();
  };

  const handleDelete = async (c: CouponRow) => {
    try {
      const res = await apiFetch<{ deleted: boolean; deactivated: boolean }>(
        `/api/v1/admin/coupons/${c.id}`,
        { method: "DELETE" },
      );
      showToast({
        message: res.deleted
          ? "Coupon deleted"
          : "Coupon deactivated (has redemption history)",
      });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to remove coupon",
        isError: true,
      });
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-[22px] font-medium text-ink">Coupons</h1>
      <form
        onSubmit={handleCreate}
        className="grid gap-3 border border-mist bg-paper p-5 sm:grid-cols-6 sm:items-end"
      >
        <Input
          label="Code"
          placeholder="FESTIVE15"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
        <Select
          label="Type"
          value={type}
          onChange={(e) => setType(e.target.value as CouponRow["type"])}
          options={[
            { value: "percent", label: "Percent (bp: 1000=10%)" },
            { value: "fixed", label: "Fixed (₹)" },
            { value: "free_shipping", label: "Free shipping" },
          ]}
        />
        <Input
          label={type === "fixed" ? "Discount (₹)" : "Value (bp)"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Input
          label="Max discount (₹)"
          placeholder="Optional"
          value={maxDisc}
          onChange={(e) => setMaxDisc(e.target.value)}
        />
        <Input
          label="Min subtotal (₹)"
          value={minSub}
          onChange={(e) => setMinSub(e.target.value)}
        />
        <Button type="submit">Create coupon</Button>
      </form>

      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Offer</th>
              <th className="px-4 py-3 text-right">Min bag</th>
              <th className="px-4 py-3 text-right">Redemptions</th>
              <th className="px-4 py-3 text-right">Discount given</th>
              <th className="px-4 py-3 text-right">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((c) => (
              <tr key={c.id} className="h-[46px]">
                <td className="px-4 font-medium text-ink">{c.code}</td>
                <td className="px-4">
                  {c.type === "percent"
                    ? `${(c.value / 100).toFixed(0)}%${c.max_discount_paise ? ` (cap ${formatInr(c.max_discount_paise)})` : ""}`
                    : c.type === "fixed"
                      ? `${formatInr(c.value)} off`
                      : "Free shipping"}
                </td>
                <td className="px-4 text-right">
                  {formatInr(c.min_subtotal_paise)}
                </td>
                <td className="px-4 text-right">{c.redemptions_count}</td>
                <td className="px-4 text-right">
                  {formatInr(c.total_discount_paise)}
                </td>
                <td className="px-4 text-right">
                  <button
                    type="button"
                    onClick={() => void toggleActive(c.id, c.is_active)}
                  >
                    <Badge tone={c.is_active ? "sage" : "neutral"}>
                      {c.is_active ? "Active" : "Paused"}
                    </Badge>
                  </button>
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
                      onClick={() => void handleDelete(c)}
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
        title={`Edit coupon: ${editing?.code ?? ""}`}
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Code"
              value={editCode}
              onChange={(e) => setEditCode(e.target.value)}
              required
            />
            <Select
              label="Type"
              value={editType}
              onChange={(e) => setEditType(e.target.value as CouponRow["type"])}
              options={[
                { value: "percent", label: "Percent (bp: 1000=10%)" },
                { value: "fixed", label: "Fixed (₹)" },
                { value: "free_shipping", label: "Free shipping" },
              ]}
            />
            <Input
              label={editType === "fixed" ? "Discount (₹)" : "Value (bp)"}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
            />
            <Input
              label="Max discount cap (₹)"
              placeholder="Optional"
              value={editMaxDisc}
              onChange={(e) => setEditMaxDisc(e.target.value)}
            />
            <Input
              label="Min bag subtotal (₹)"
              value={editMinSub}
              onChange={(e) => setEditMinSub(e.target.value)}
            />
            <Input
              label="Total usage limit"
              placeholder="Unlimited"
              value={editUsageLimit}
              onChange={(e) => setEditUsageLimit(e.target.value)}
            />
            <Input
              label="Per customer limit"
              type="number"
              min={1}
              value={editPerUser}
              onChange={(e) => setEditPerUser(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
            />
            Coupon active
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
    </div>
  );
}
