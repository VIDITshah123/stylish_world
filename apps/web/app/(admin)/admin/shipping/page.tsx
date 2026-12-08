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

interface RuleRow {
  id: string;
  name: string;
  shipping_class: "standard" | "fragile" | "restricted";
  flat_rate_paise: number;
  free_above_paise: number | null;
  is_active: number;
}

interface PinRow {
  pincode: string;
  city: string | null;
  state_code: string | null;
  cod_allowed: number;
  restricted_allowed: number;
  eta_min_days: number | null;
  eta_max_days: number | null;
  is_active: number;
}

export default function AdminShippingPage() {
  const { showToast } = useToast();
  const [csv, setCsv] = React.useState(
    "pincode,state_code,city,cod_allowed,restricted_allowed,eta_min_days,eta_max_days\n302001,08,Jaipur,1,1,2,4",
  );

  const [ruleModal, setRuleModal] = React.useState<{
    mode: "create" | "edit";
    rule?: RuleRow;
  } | null>(null);
  const [ruleName, setRuleName] = React.useState("");
  const [ruleClass, setRuleClass] =
    React.useState<RuleRow["shipping_class"]>("standard");
  const [ruleFlatRupees, setRuleFlatRupees] = React.useState("99");
  const [ruleFreeAboveRupees, setRuleFreeAboveRupees] = React.useState("");
  const [ruleActive, setRuleActive] = React.useState(true);

  const [pinModal, setPinModal] = React.useState<{
    mode: "create" | "edit";
    pin?: PinRow;
  } | null>(null);
  const [pinCode, setPinCode] = React.useState("");
  const [pinCity, setPinCity] = React.useState("");
  const [pinState, setPinState] = React.useState("");
  const [pinCod, setPinCod] = React.useState(true);
  const [pinRestricted, setPinRestricted] = React.useState(true);
  const [pinMinEta, setPinMinEta] = React.useState("2");
  const [pinMaxEta, setPinMaxEta] = React.useState("5");

  const rulesQ = useQuery({
    queryKey: ["admin-ship-rules"],
    queryFn: () =>
      apiFetch<{ items: RuleRow[] }>("/api/v1/admin/shipping/rules"),
  });

  const pinQ = useQuery({
    queryKey: ["admin-pincodes"],
    queryFn: () =>
      apiFetch<{ items: PinRow[] }>("/api/v1/admin/shipping/pincodes"),
  });

  const openRuleCreate = () => {
    setRuleModal({ mode: "create" });
    setRuleName("");
    setRuleClass("standard");
    setRuleFlatRupees("99");
    setRuleFreeAboveRupees("1999");
    setRuleActive(true);
  };

  const openRuleEdit = (r: RuleRow) => {
    setRuleModal({ mode: "edit", rule: r });
    setRuleName(r.name);
    setRuleClass(r.shipping_class);
    setRuleFlatRupees(String(r.flat_rate_paise / 100));
    setRuleFreeAboveRupees(
      r.free_above_paise != null ? String(r.free_above_paise / 100) : "",
    );
    setRuleActive(r.is_active === 1);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleModal) return;
    try {
      const payload = {
        name: ruleName,
        shippingClass: ruleClass,
        flatRatePaise: Math.round(Number(ruleFlatRupees) * 100),
        freeAbovePaise: ruleFreeAboveRupees
          ? Math.round(Number(ruleFreeAboveRupees) * 100)
          : null,
        isActive: ruleActive,
      };
      if (ruleModal.mode === "create") {
        await apiFetch("/api/v1/admin/shipping/rules", {
          method: "POST",
          json: payload,
        });
        showToast({ message: "Shipping rule added" });
      } else if (ruleModal.rule) {
        await apiFetch(`/api/v1/admin/shipping/rules/${ruleModal.rule.id}`, {
          method: "PATCH",
          json: payload,
        });
        showToast({ message: "Shipping rule updated" });
      }
      setRuleModal(null);
      await rulesQ.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to save rule",
        isError: true,
      });
    }
  };

  const handleDeleteRule = async (id: string) => {
    try {
      await apiFetch(`/api/v1/admin/shipping/rules/${id}`, {
        method: "DELETE",
      });
      showToast({ message: "Shipping rule deleted" });
      await rulesQ.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to delete rule",
        isError: true,
      });
    }
  };

  const openPinCreate = () => {
    setPinModal({ mode: "create" });
    setPinCode("");
    setPinCity("");
    setPinState("27");
    setPinCod(true);
    setPinRestricted(true);
    setPinMinEta("2");
    setPinMaxEta("5");
  };

  const openPinEdit = (p: PinRow) => {
    setPinModal({ mode: "edit", pin: p });
    setPinCode(p.pincode);
    setPinCity(p.city ?? "");
    setPinState(p.state_code ?? "");
    setPinCod(p.cod_allowed === 1);
    setPinRestricted(p.restricted_allowed === 1);
    setPinMinEta(String(p.eta_min_days ?? 2));
    setPinMaxEta(String(p.eta_max_days ?? 5));
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/v1/admin/shipping/pincodes/${pinCode}`, {
        method: "PUT",
        json: {
          city: pinCity || null,
          stateCode: pinState || null,
          codAllowed: pinCod,
          restrictedAllowed: pinRestricted,
          etaMinDays: Number(pinMinEta) || 2,
          etaMaxDays: Number(pinMaxEta) || 5,
          isActive: true,
        },
      });
      setPinModal(null);
      showToast({ message: `PIN ${pinCode} saved` });
      await pinQ.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to save PIN",
        isError: true,
      });
    }
  };

  const handleDeletePin = async (pincode: string) => {
    try {
      await apiFetch(`/api/v1/admin/shipping/pincodes/${pincode}`, {
        method: "DELETE",
      });
      showToast({ message: `PIN ${pincode} deleted` });
      await pinQ.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to delete PIN",
        isError: true,
      });
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ imported: number }>(
      "/api/v1/admin/shipping/pincodes",
      {
        method: "POST",
        json: { csv },
      },
    );
    showToast({ message: `Imported ${res.imported} PIN code(s)` });
    await pinQ.refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[22px] font-medium text-ink">
          Shipping rules &amp; serviceable PIN codes
        </h1>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={openPinCreate}>
            Add PIN code
          </Button>
          <Button onClick={openRuleCreate}>Add shipping rule</Button>
        </div>
      </div>

      <div className="border border-mist bg-paper p-5">
        <h2 className="mb-3 font-medium text-ink">Shipping rules</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-mist text-pewter">
                <th className="py-2 pr-4">Rule</th>
                <th className="py-2 pr-4">Class</th>
                <th className="py-2 pr-4">Rate</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mist">
              {(rulesQ.data?.items ?? []).map((r) => (
                <tr key={r.id} className="h-[44px]">
                  <td className="pr-4 font-medium text-ink">{r.name}</td>
                  <td className="pr-4 capitalize">{r.shipping_class}</td>
                  <td className="pr-4 tabular-nums">
                    {formatInr(r.flat_rate_paise)}
                    {r.free_above_paise
                      ? ` · Free above ${formatInr(r.free_above_paise)}`
                      : ""}
                  </td>
                  <td className="pr-4">
                    <Badge tone={r.is_active ? "sage" : "neutral"}>
                      {r.is_active ? "Active" : "Paused"}
                    </Badge>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openRuleEdit(r)}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => void handleDeleteRule(r.id)}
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
      </div>

      <form
        onSubmit={handleImport}
        className="space-y-3 border border-mist bg-paper p-5"
      >
        <h2 className="font-medium text-ink">Bulk import PIN codes (CSV)</h2>
        <textarea
          rows={3}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          className="w-full rounded-control border border-mist p-3 font-mono text-[12px]"
        />
        <Button type="submit" variant="secondary">
          Import CSV PIN codes
        </Button>
      </form>

      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3">PIN</th>
              <th className="px-4 py-3">City / State</th>
              <th className="px-4 py-3">COD</th>
              <th className="px-4 py-3">Perfumes / Restricted</th>
              <th className="px-4 py-3">ETA</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(pinQ.data?.items ?? []).map((p) => (
              <tr key={p.pincode} className="h-[46px]">
                <td className="px-4 font-medium text-ink">{p.pincode}</td>
                <td className="px-4">
                  {p.city ?? "—"} ({p.state_code ?? "—"})
                </td>
                <td className="px-4">
                  <Badge tone={p.cod_allowed ? "sage" : "brick"}>
                    {p.cod_allowed ? "Allowed" : "No COD"}
                  </Badge>
                </td>
                <td className="px-4">
                  <Badge tone={p.restricted_allowed ? "sage" : "ochre"}>
                    {p.restricted_allowed ? "Allowed" : "Blocked"}
                  </Badge>
                </td>
                <td className="px-4 text-pewter">
                  {p.eta_min_days}–{p.eta_max_days}d
                </td>
                <td className="px-4 text-right">
                  <div className="inline-flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openPinEdit(p)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => void handleDeletePin(p.pincode)}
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
        open={Boolean(ruleModal)}
        onOpenChange={(o) => !o && setRuleModal(null)}
        title={
          ruleModal?.mode === "create"
            ? "Add shipping rule"
            : "Edit shipping rule"
        }
      >
        <form onSubmit={handleSaveRule} className="space-y-4">
          <Input
            label="Rule name"
            value={ruleName}
            onChange={(e) => setRuleName(e.target.value)}
            required
          />
          <Select
            label="Shipping class"
            value={ruleClass}
            onChange={(e) =>
              setRuleClass(e.target.value as RuleRow["shipping_class"])
            }
            options={[
              { value: "standard", label: "Standard" },
              { value: "fragile", label: "Fragile (Watches)" },
              { value: "restricted", label: "Restricted (Perfumes)" },
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Flat rate (₹)"
              type="number"
              min={0}
              value={ruleFlatRupees}
              onChange={(e) => setRuleFlatRupees(e.target.value)}
              required
            />
            <Input
              label="Free delivery above (₹)"
              type="number"
              min={0}
              placeholder="Optional"
              value={ruleFreeAboveRupees}
              onChange={(e) => setRuleFreeAboveRupees(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={ruleActive}
              onChange={(e) => setRuleActive(e.target.checked)}
            />
            Rule active
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRuleModal(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Save rule</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(pinModal)}
        onOpenChange={(o) => !o && setPinModal(null)}
        title={
          pinModal?.mode === "create"
            ? "Add serviceable PIN"
            : `Edit PIN ${pinCode}`
        }
      >
        <form onSubmit={handleSavePin} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="6-digit PIN"
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value)}
              pattern="\d{6}"
              disabled={pinModal?.mode === "edit"}
              required
            />
            <Input
              label="City"
              value={pinCity}
              onChange={(e) => setPinCity(e.target.value)}
            />
            <Input
              label="GST State Code"
              value={pinState}
              onChange={(e) => setPinState(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Min ETA (days)"
              type="number"
              min={1}
              value={pinMinEta}
              onChange={(e) => setPinMinEta(e.target.value)}
            />
            <Input
              label="Max ETA (days)"
              type="number"
              min={1}
              value={pinMaxEta}
              onChange={(e) => setPinMaxEta(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={pinCod}
                onChange={(e) => setPinCod(e.target.checked)}
              />
              COD Allowed
            </label>
            <label className="flex items-center gap-2 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={pinRestricted}
                onChange={(e) => setPinRestricted(e.target.checked)}
              />
              Perfumes / Restricted Allowed
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPinModal(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Save PIN</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
