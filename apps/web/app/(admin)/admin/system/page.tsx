"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminSystemPage() {
  const { showToast } = useToast();
  const [backingUp, setBackingUp] = React.useState(false);

  const q = useQuery({
    queryKey: ["admin-system"],
    queryFn: () =>
      apiFetch<{
        jobs: Array<{
          job_name: string;
          last_run_at: string | null;
          last_status: string | null;
          last_error: string | null;
        }>;
        failedOutbox: Array<{
          id: string;
          kind: string;
          last_error: string | null;
        }>;
        failedWebhooks: Array<{
          id: string;
          provider: string;
          type: string;
          error: string | null;
        }>;
      }>("/api/v1/admin/system"),
  });

  const handleBackup = async () => {
    setBackingUp(true);
    try {
      const res = await apiFetch<{
        path: string;
        sizeBytes: number;
        integrity: string;
      }>("/api/v1/admin/system/backups", { method: "POST" });
      showToast({
        message: `Backup verified (${res.integrity}, ${res.sizeBytes} bytes)`,
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Backup failed",
        isError: true,
      });
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-medium text-ink">
          System, backups &amp; jobs
        </h1>
        <Button loading={backingUp} onClick={() => void handleBackup()}>
          Run verified SQLite backup
        </Button>
      </div>

      <div className="border border-mist bg-paper p-5">
        <h2 className="mb-3 font-medium text-ink">Background jobs</h2>
        {(q.data?.jobs ?? []).length === 0 ? (
          <p className="text-pewter">No job runs recorded yet.</p>
        ) : (
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-mist text-pewter">
                <th className="py-2">Job</th>
                <th className="py-2">Last run</th>
                <th className="py-2">Status</th>
                <th className="py-2">Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mist">
              {q.data?.jobs.map((j) => (
                <tr key={j.job_name} className="h-[40px]">
                  <td className="font-medium text-ink">{j.job_name}</td>
                  <td className="text-pewter">{j.last_run_at ?? "—"}</td>
                  <td>
                    <Badge tone={j.last_status === "ok" ? "sage" : "brick"}>
                      {j.last_status ?? "pending"}
                    </Badge>
                  </td>
                  <td className="text-brick">{j.last_error ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="border border-mist bg-paper p-5">
          <h2 className="mb-2 font-medium text-ink">Failed emails (outbox)</h2>
          <p className="text-[13px] text-pewter">
            {(q.data?.failedOutbox ?? []).length === 0
              ? "No failed emails."
              : `${q.data?.failedOutbox.length} failed email(s).`}
          </p>
        </div>
        <div className="border border-mist bg-paper p-5">
          <h2 className="mb-2 font-medium text-ink">Failed webhooks</h2>
          <p className="text-[13px] text-pewter">
            {(q.data?.failedWebhooks ?? []).length === 0
              ? "No failed webhooks."
              : `${q.data?.failedWebhooks.length} failed webhook(s).`}
          </p>
        </div>
      </div>
    </div>
  );
}
