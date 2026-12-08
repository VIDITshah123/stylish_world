"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { INDIAN_STATE_CODES } from "@stylish-world/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AccountAddressesPage() {
  const { showToast } = useToast();
  const [adding, setAdding] = React.useState(false);
  const [form, setForm] = React.useState({
    fullName: "",
    phone: "",
    line1: "",
    city: "",
    stateCode: "24",
    pincode: "",
  });

  const q = useQuery({
    queryKey: ["addresses"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          full_name: string;
          phone: string;
          line1: string;
          city: string;
          state_code: string;
          pincode: string;
          is_default: number;
        }>;
      }>("/api/v1/me/addresses"),
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/me/addresses", { method: "POST", json: form });
      setAdding(false);
      setForm({
        fullName: "",
        phone: "",
        line1: "",
        city: "",
        stateCode: "24",
        pincode: "",
      });
      showToast({ message: "Address saved" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to save address",
        isError: true,
      });
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/v1/me/addresses/${id}`, { method: "DELETE" });
    showToast({ message: "Address removed" });
    await q.refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[32px] font-normal text-ink">
          Addresses
        </h1>
        <Button variant="secondary" onClick={() => setAdding((v) => !v)}>
          {adding ? "Cancel" : "Add address"}
        </Button>
      </div>

      {adding ? (
        <form onSubmit={handleAdd} className="space-y-4 border border-mist p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Full name"
              value={form.fullName}
              onChange={(e) =>
                setForm((p) => ({ ...p, fullName: e.target.value }))
              }
              required
            />
            <Input
              label="Mobile number"
              value={form.phone}
              onChange={(e) =>
                setForm((p) => ({ ...p, phone: e.target.value }))
              }
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="PIN code"
              maxLength={6}
              value={form.pincode}
              onChange={(e) =>
                setForm((p) => ({ ...p, pincode: e.target.value }))
              }
              required
            />
            <Input
              label="City"
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              required
            />
            <Select
              label="State"
              value={form.stateCode}
              onChange={(e) =>
                setForm((p) => ({ ...p, stateCode: e.target.value }))
              }
              options={Object.entries(INDIAN_STATE_CODES).map(
                ([code, name]) => ({
                  value: code,
                  label: name,
                }),
              )}
            />
          </div>
          <Input
            label="Address line 1"
            value={form.line1}
            onChange={(e) => setForm((p) => ({ ...p, line1: e.target.value }))}
            required
          />
          <Button type="submit">Save address</Button>
        </form>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {(q.data?.items ?? []).map((a) => (
          <div
            key={a.id}
            className="flex flex-col justify-between border border-mist p-4 text-[14px]"
          >
            <div>
              <p className="font-medium text-ink">{a.full_name}</p>
              <p className="mt-1 text-graphite">
                {a.line1}, {a.city}, State {a.state_code} — {a.pincode}
              </p>
              <p className="mt-1 text-pewter">{a.phone}</p>
            </div>
            <div className="mt-4">
              <button
                type="button"
                onClick={() => void handleDelete(a.id)}
                className="text-[13px] text-brick underline"
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
