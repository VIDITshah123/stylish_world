"use client";

import { useQuery } from "@tanstack/react-query";
import { formatIstDateTime } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-client";

export default function AdminAuditLogPage() {
  const q = useQuery({
    queryKey: ["admin-audit-logs"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          actorId: string | null;
          action: string;
          entityType: string;
          entityId: string | null;
          ip: string | null;
          createdAt: string;
        }>;
      }>("/api/v1/admin/audit-logs?limit=100"),
  });

  return (
    <div className="space-y-5">
      <h1 className="text-[22px] font-medium text-ink">
        Audit log (append-only)
      </h1>
      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-mist text-[12px] text-pewter">
              <th className="px-4 py-3">When (IST)</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Actor ID</th>
              <th className="px-4 py-3">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.items ?? []).map((row) => (
              <tr key={row.id} className="h-[44px]">
                <td className="px-4 tabular-nums text-pewter">
                  {formatIstDateTime(row.createdAt)}
                </td>
                <td className="px-4">
                  <Badge>{row.action}</Badge>
                </td>
                <td className="px-4">
                  {row.entityType}{" "}
                  {row.entityId ? `(${row.entityId.slice(0, 10)})` : ""}
                </td>
                <td className="px-4 font-mono text-[12px] text-pewter">
                  {row.actorId?.slice(0, 10) ?? "System"}
                </td>
                <td className="px-4 text-pewter">{row.ip ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
