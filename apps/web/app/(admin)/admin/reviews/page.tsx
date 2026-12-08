"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

export default function AdminReviewsPage() {
  const { showToast } = useToast();

  const q = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          product_name: string;
          customer_name: string | null;
          rating: number;
          title: string | null;
          body: string | null;
          status: string;
        }>;
      }>("/api/v1/admin/reviews"),
  });

  const moderate = async (id: string, status: "published" | "hidden") => {
    await apiFetch(`/api/v1/admin/reviews/${id}`, {
      method: "PATCH",
      json: { status },
    });
    showToast({ message: `Review ${status}` });
    await q.refetch();
  };

  const removeReview = async (id: string) => {
    await apiFetch(`/api/v1/admin/reviews/${id}`, { method: "DELETE" });
    showToast({ message: "Review deleted" });
    await q.refetch();
  };

  return (
    <div className="space-y-5">
      <h1 className="text-[22px] font-medium text-ink">
        Review moderation (P1)
      </h1>

      <div className="space-y-3">
        {(q.data?.items ?? []).length === 0 ? (
          <div className="border border-mist bg-paper p-8 text-center text-pewter">
            No reviews submitted yet.
          </div>
        ) : (
          (q.data?.items ?? []).map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-4 border border-mist bg-paper p-4"
            >
              <div>
                <p className="font-medium text-ink">
                  {r.product_name} · {"★".repeat(r.rating)}
                </p>
                <p className="text-[13px] text-pewter">
                  {r.customer_name ?? "Verified purchaser"}
                </p>
                {r.title ? (
                  <p className="mt-1 font-medium text-ink">{r.title}</p>
                ) : null}
                {r.body ? (
                  <p className="text-[13px] text-graphite">{r.body}</p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={r.status === "published" ? "sage" : "ochre"}>
                  {r.status}
                </Badge>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void moderate(r.id, "published")}
                >
                  Publish
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void moderate(r.id, "hidden")}
                >
                  Hide
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => void removeReview(r.id)}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
