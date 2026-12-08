"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { STAFF_ROLES } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminStaffPage() {
  const { showToast } = useToast();
  const [email, setEmail] = React.useState("");
  const [role, setRole] =
    React.useState<(typeof STAFF_ROLES)[number]>("fulfilment");

  const q = useQuery({
    queryKey: ["admin-staff"],
    queryFn: () =>
      apiFetch<{
        staff: Array<{
          id: string;
          email: string;
          name: string | null;
          role: string;
          status: string;
        }>;
        invites: Array<{
          id: string;
          email: string;
          role: string;
          status: string;
        }>;
      }>("/api/v1/admin/staff"),
  });

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/staff/invite", {
        method: "POST",
        json: { email, role },
      });
      setEmail("");
      showToast({ message: "Staff invite sent" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to invite staff",
        isError: true,
      });
    }
  };

  const handleUpdateStaff = async (
    userId: string,
    patch: { role?: string; status?: "active" | "blocked" },
  ) => {
    try {
      await apiFetch(`/api/v1/admin/staff/${userId}`, {
        method: "PATCH",
        json: patch,
      });
      showToast({ message: "Staff access updated" });
      await q.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to update staff access",
        isError: true,
      });
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    try {
      await apiFetch(`/api/v1/admin/staff/invites/${inviteId}`, {
        method: "DELETE",
      });
      showToast({ message: "Invite revoked" });
      await q.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to revoke invite",
        isError: true,
      });
    }
  };

  const pendingInvites = (q.data?.invites ?? []).filter(
    (inv) => inv.status === "pending",
  );

  return (
    <div className="space-y-6">
      <h1 className="text-[22px] font-medium text-ink">Staff &amp; roles</h1>

      <form
        onSubmit={handleInvite}
        className="grid gap-3 border border-mist bg-paper p-5 sm:grid-cols-3 sm:items-end"
      >
        <Input
          label="Google email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Select
          label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value as typeof role)}
          options={STAFF_ROLES.map((r) => ({ value: r, label: r }))}
        />
        <Button type="submit">Invite staff</Button>
      </form>

      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3">Name / Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.staff ?? []).map((u) => (
              <tr key={u.id} className="h-[48px]">
                <td className="px-4 py-2">
                  <p className="font-medium text-ink">{u.name ?? u.email}</p>
                  <p className="text-[12px] text-pewter">{u.email}</p>
                </td>
                <td className="px-4">
                  <select
                    aria-label={`Role for ${u.email}`}
                    value={u.role}
                    onChange={(e) =>
                      void handleUpdateStaff(u.id, { role: e.target.value })
                    }
                    className="h-[36px] rounded-control border border-mist bg-canvas px-2 text-[13px] capitalize text-ink"
                  >
                    {STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                    <option value="customer">Demote to customer</option>
                  </select>
                </td>
                <td className="px-4">
                  <Badge tone={u.status === "active" ? "sage" : "brick"}>
                    {u.status}
                  </Badge>
                </td>
                <td className="px-4 text-right">
                  <Button
                    size="sm"
                    variant={
                      u.status === "active" ? "destructive" : "secondary"
                    }
                    onClick={() =>
                      void handleUpdateStaff(u.id, {
                        status: u.status === "active" ? "blocked" : "active",
                      })
                    }
                  >
                    {u.status === "active" ? "Block" : "Activate"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pendingInvites.length > 0 ? (
        <div className="border border-mist bg-paper p-5">
          <h2 className="mb-3 font-medium text-ink">Pending invites</h2>
          <ul className="divide-y divide-mist text-[13px]">
            {pendingInvites.map((inv) => (
              <li
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <span className="font-medium text-ink">{inv.email}</span>{" "}
                  <Badge>{inv.role}</Badge>
                </div>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => void handleRevokeInvite(inv.id)}
                >
                  Revoke invite
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
