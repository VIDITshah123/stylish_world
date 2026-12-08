"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminSettingsPage() {
  const { showToast } = useToast();
  const q = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () =>
      apiFetch<{ settings: Record<string, Record<string, unknown>> }>(
        "/api/v1/admin/settings",
      ),
  });

  const [storeName, setStoreName] = React.useState("Stylish World");
  const [gstin, setGstin] = React.useState("");
  const [stateCode, setStateCode] = React.useState("24");
  const [codEnabled, setCodEnabled] = React.useState(true);
  const [codMaxRupees, setCodMaxRupees] = React.useState("10000");

  React.useEffect(() => {
    if (q.data?.settings) {
      const st = q.data.settings.store ?? {};
      const cod = q.data.settings.cod ?? {};
      if (typeof st.name === "string") setStoreName(st.name);
      if (typeof st.gstin === "string") setGstin(st.gstin);
      if (typeof st.stateCode === "string") setStateCode(st.stateCode);
      if (typeof cod.enabled === "boolean") setCodEnabled(cod.enabled);
      if (typeof cod.maxOrderPaise === "number")
        setCodMaxRupees(String(cod.maxOrderPaise / 100));
    }
  }, [q.data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/settings/store", {
        method: "PATCH",
        json: {
          ...(q.data?.settings.store ?? {}),
          name: storeName,
          gstin,
          stateCode,
        },
      });
      await apiFetch("/api/v1/admin/settings/cod", {
        method: "PATCH",
        json: {
          ...(q.data?.settings.cod ?? {}),
          enabled: codEnabled,
          maxOrderPaise: Math.round(Number(codMaxRupees) * 100),
        },
      });
      showToast({ message: "Settings saved" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to save settings",
        isError: true,
      });
    }
  };

  return (
    <div className="max-w-[600px] space-y-6">
      <h1 className="text-[22px] font-medium text-ink">
        Store &amp; tax settings
      </h1>
      <form
        onSubmit={handleSave}
        className="space-y-4 border border-mist bg-paper p-6"
      >
        <Input
          label="Store name"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Store GSTIN"
            value={gstin}
            onChange={(e) => setGstin(e.target.value)}
          />
          <Input
            label="Registered GST state code"
            maxLength={2}
            value={stateCode}
            onChange={(e) => setStateCode(e.target.value)}
          />
        </div>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[14px]">
          <input
            type="checkbox"
            checked={codEnabled}
            onChange={(e) => setCodEnabled(e.target.checked)}
            className="h-4 w-4 accent-ink"
          />
          <span>Enable Cash on Delivery</span>
        </label>
        <Input
          label="COD maximum order value (₹)"
          type="number"
          value={codMaxRupees}
          onChange={(e) => setCodMaxRupees(e.target.value)}
        />
        <Button type="submit">Save settings</Button>
      </form>
    </div>
  );
}
