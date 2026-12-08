"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useShop } from "@/components/shop/bag-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function ProfilePage() {
  const router = useRouter();
  const { user, refreshAuth } = useShop();
  const { showToast } = useToast();
  const [name, setName] = React.useState(user?.name ?? "");
  const [phone, setPhone] = React.useState(user?.phone ?? "");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (user) {
      setName(user.name ?? "");
      setPhone(user.phone ?? "");
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/v1/me", {
        method: "PATCH",
        json: {
          name: name.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        },
      });
      await refreshAuth();
      showToast({ message: "Profile updated" });
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to update profile",
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async (all: boolean) => {
    await apiFetch(all ? "/api/v1/auth/logout-all" : "/api/v1/auth/logout", {
      method: "POST",
    });
    await refreshAuth();
    router.push("/");
  };

  return (
    <div className="max-w-[520px] space-y-8">
      <h1 className="font-display text-[32px] font-normal text-ink">Profile</h1>

      <form onSubmit={handleSave} className="space-y-4">
        <Input label="Google email" value={user?.email ?? ""} disabled />
        <Input
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Input
          label="Mobile number"
          placeholder="+919876543210"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Button type="submit" loading={saving}>
          Save profile
        </Button>
      </form>

      <div className="space-y-3 border-t border-mist pt-6">
        <h2 className="text-[16px] font-medium text-ink">
          Sessions &amp; privacy
        </h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => void handleLogout(false)}>
            Sign out
          </Button>
          <Button variant="secondary" onClick={() => void handleLogout(true)}>
            Sign out of all devices
          </Button>
          <a
            href="/api/v1/me/export"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-control border border-mist px-4 text-[14px] text-ink hover:border-ink"
          >
            Export my data (JSON)
          </a>
        </div>
      </div>
    </div>
  );
}
