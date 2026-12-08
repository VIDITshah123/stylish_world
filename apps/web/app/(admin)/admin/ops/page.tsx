"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminOpsPage() {
  const { showToast } = useToast();
  const [taskTitle, setTaskTitle] = React.useState("");

  const q = useQuery({
    queryKey: ["admin-ops"],
    queryFn: () =>
      apiFetch<{
        autoItems: Array<{
          key: string;
          label: string;
          count: number;
          href: string;
        }>;
        manualTasks: Array<{
          id: string;
          title: string;
          due_date: string | null;
          status: string;
        }>;
      }>("/api/v1/admin/ops/checklist"),
  });

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await apiFetch("/api/v1/admin/tasks", {
      method: "POST",
      json: { title: taskTitle.trim() },
    });
    setTaskTitle("");
    showToast({ message: "Task added" });
    await q.refetch();
  };

  const handleDone = async (id: string) => {
    await apiFetch(`/api/v1/admin/tasks/${id}`, {
      method: "PATCH",
      json: { status: "done" },
    });
    showToast({ message: "Task completed" });
    await q.refetch();
  };

  const handleDeleteTask = async (id: string) => {
    await apiFetch(`/api/v1/admin/tasks/${id}`, { method: "DELETE" });
    showToast({ message: "Task deleted" });
    await q.refetch();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-[22px] font-medium text-ink">
        Daily operations checklist (P1)
      </h1>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="border border-mist bg-paper p-5">
          <h2 className="mb-3 font-medium text-ink">Auto-generated queue</h2>
          <ul className="divide-y divide-mist">
            {(q.data?.autoItems ?? []).map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className="flex min-h-[46px] items-center justify-between hover:bg-fog"
                >
                  <span className="text-graphite">{item.label}</span>
                  <Badge tone={item.count > 0 ? "ochre" : "sage"}>
                    {item.count}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4 border border-mist bg-paper p-5">
          <h2 className="font-medium text-ink">Manual chores</h2>
          <form onSubmit={handleAddTask} className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="New task"
                placeholder="Order packaging tape..."
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary">
              Add
            </Button>
          </form>

          <ul className="divide-y divide-mist">
            {(q.data?.manualTasks ?? []).map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <span className="text-ink">{t.title}</span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleDone(t.id)}
                  >
                    Done
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void handleDeleteTask(t.id)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
