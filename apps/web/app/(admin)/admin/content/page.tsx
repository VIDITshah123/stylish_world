"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

interface CmsPageRow {
  id: string;
  slug: string;
  title: string;
  body: string;
  is_published: number;
}

export default function AdminContentPage() {
  const { showToast } = useToast();
  const [announcement, setAnnouncement] = React.useState("");
  const [annHref, setAnnHref] = React.useState("/c/clothing");

  const [edHeadline, setEdHeadline] = React.useState("");
  const [edBody, setEdBody] = React.useState("");
  const [edLinkLabel, setEdLinkLabel] = React.useState("");
  const [edHref, setEdHref] = React.useState("");

  const [pageModal, setPageModal] = React.useState<{
    mode: "create" | "edit";
    page?: CmsPageRow;
  } | null>(null);
  const [pageSlug, setPageSlug] = React.useState("");
  const [pageTitle, setPageTitle] = React.useState("");
  const [pageBody, setPageBody] = React.useState("");
  const [pagePublished, setPagePublished] = React.useState(true);

  const blocksQ = useQuery({
    queryKey: ["admin-cms-blocks"],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          id: string;
          placement: string;
          type: string;
          payload: string;
          is_active: number;
        }>;
      }>("/api/v1/admin/cms/blocks"),
  });
  const pagesQ = useQuery({
    queryKey: ["admin-cms-pages"],
    queryFn: () => apiFetch<{ items: CmsPageRow[] }>("/api/v1/admin/cms/pages"),
  });

  const annBlock = blocksQ.data?.items.find(
    (b) => b.placement === "announcement_bar",
  );
  const editorialBlock = blocksQ.data?.items.find(
    (b) => b.placement === "home_editorial",
  );

  React.useEffect(() => {
    if (annBlock) {
      try {
        const p = JSON.parse(annBlock.payload) as {
          text?: string;
          href?: string;
        };
        setAnnouncement(p.text ?? "");
        setAnnHref(p.href ?? "/c/clothing");
      } catch {
        // ignore
      }
    }
    if (editorialBlock) {
      try {
        const p = JSON.parse(editorialBlock.payload) as {
          headline?: string;
          body?: string;
          linkLabel?: string;
          href?: string;
        };
        setEdHeadline(p.headline ?? "");
        setEdBody(p.body ?? "");
        setEdLinkLabel(p.linkLabel ?? "");
        setEdHref(p.href ?? "/about");
      } catch {
        // ignore
      }
    }
  }, [annBlock, editorialBlock]);

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annBlock) return;
    await apiFetch(`/api/v1/admin/cms/blocks/${annBlock.id}`, {
      method: "PATCH",
      json: { payload: { text: announcement, href: annHref } },
    });
    showToast({ message: "Announcement updated" });
    await blocksQ.refetch();
  };

  const handleSaveEditorial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorialBlock) return;
    let existingPayload: Record<string, unknown> = {};
    try {
      existingPayload = JSON.parse(editorialBlock.payload) as Record<
        string,
        unknown
      >;
    } catch {
      // ignore
    }
    await apiFetch(`/api/v1/admin/cms/blocks/${editorialBlock.id}`, {
      method: "PATCH",
      json: {
        payload: {
          ...existingPayload,
          headline: edHeadline,
          body: edBody,
          linkLabel: edLinkLabel,
          href: edHref,
        },
      },
    });
    showToast({ message: "Editorial story block updated" });
    await blocksQ.refetch();
  };

  const openPageCreate = () => {
    setPageModal({ mode: "create" });
    setPageSlug("");
    setPageTitle("");
    setPageBody("");
    setPagePublished(true);
  };

  const openPageEdit = (p: CmsPageRow) => {
    setPageModal({ mode: "edit", page: p });
    setPageSlug(p.slug);
    setPageTitle(p.title);
    setPageBody(p.body);
    setPagePublished(p.is_published === 1);
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageModal) return;
    try {
      if (pageModal.mode === "create") {
        await apiFetch("/api/v1/admin/cms/pages", {
          method: "POST",
          json: {
            slug: pageSlug,
            title: pageTitle,
            body: pageBody,
            isPublished: pagePublished,
          },
        });
        showToast({ message: "Page created" });
      } else if (pageModal.page) {
        await apiFetch(`/api/v1/admin/cms/pages/${pageModal.page.id}`, {
          method: "PATCH",
          json: {
            title: pageTitle,
            body: pageBody,
            isPublished: pagePublished,
          },
        });
        showToast({ message: "Page updated" });
      }
      setPageModal(null);
      await pagesQ.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to save page",
        isError: true,
      });
    }
  };

  const handleDeletePage = async (p: CmsPageRow) => {
    try {
      await apiFetch(`/api/v1/admin/cms/pages/${p.id}`, { method: "DELETE" });
      showToast({ message: `Page "/${p.slug}" deleted` });
      await pagesQ.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to delete page",
        isError: true,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[22px] font-medium text-ink">
          Content &amp; pages (CMS)
        </h1>
        <Button onClick={openPageCreate}>New page</Button>
      </div>

      {annBlock ? (
        <form
          onSubmit={handleSaveAnnouncement}
          className="grid gap-3 border border-mist bg-paper p-5 sm:grid-cols-3 sm:items-end"
        >
          <Input
            label="Top announcement bar text"
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
          />
          <Input
            label="Target link"
            value={annHref}
            onChange={(e) => setAnnHref(e.target.value)}
          />
          <Button type="submit">Save announcement</Button>
        </form>
      ) : null}

      {editorialBlock ? (
        <form
          onSubmit={handleSaveEditorial}
          className="space-y-3 border border-mist bg-paper p-5"
        >
          <h2 className="font-medium text-ink">Home editorial split block</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Headline"
              value={edHeadline}
              onChange={(e) => setEdHeadline(e.target.value)}
            />
            <Input
              label="CTA label"
              value={edLinkLabel}
              onChange={(e) => setEdLinkLabel(e.target.value)}
            />
            <Input
              label="CTA link"
              value={edHref}
              onChange={(e) => setEdHref(e.target.value)}
            />
          </div>
          <label className="block text-[13px] font-medium text-graphite">
            Body copy
            <textarea
              rows={3}
              value={edBody}
              onChange={(e) => setEdBody(e.target.value)}
              className="mt-1.5 w-full rounded-control border border-mist bg-canvas p-3 text-[13px] text-ink"
            />
          </label>
          <Button type="submit">Save editorial section</Button>
        </form>
      ) : null}

      <div className="border border-mist bg-paper p-5">
        <h2 className="mb-3 font-medium text-ink">Static &amp; policy pages</h2>
        <ul className="divide-y divide-mist">
          {(pagesQ.data?.items ?? []).map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium text-ink">{p.title}</p>
                  <Badge tone={p.is_published ? "sage" : "neutral"}>
                    {p.is_published ? "Published" : "Draft"}
                  </Badge>
                </div>
                <p className="text-[12px] text-pewter">/{p.slug}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/${p.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2 text-[13px] underline"
                >
                  View
                </a>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => openPageEdit(p)}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => void handleDeletePage(p)}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <Modal
        open={Boolean(pageModal)}
        onOpenChange={(o) => !o && setPageModal(null)}
        title={
          pageModal?.mode === "create"
            ? "Create static page"
            : `Edit /${pageSlug}`
        }
      >
        <form onSubmit={handleSavePage} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Page title"
              value={pageTitle}
              onChange={(e) => {
                setPageTitle(e.target.value);
                if (pageModal?.mode === "create") {
                  setPageSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, ""),
                  );
                }
              }}
              required
            />
            <Input
              label="URL slug"
              value={pageSlug}
              onChange={(e) => setPageSlug(e.target.value)}
              disabled={pageModal?.mode === "edit"}
              required
            />
          </div>
          <label className="block text-[13px] font-medium text-graphite">
            Page content
            <textarea
              rows={6}
              value={pageBody}
              onChange={(e) => setPageBody(e.target.value)}
              required
              className="mt-1.5 w-full rounded-control border border-mist bg-canvas p-3 text-[13px] text-ink"
            />
          </label>
          <label className="flex items-center gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={pagePublished}
              onChange={(e) => setPagePublished(e.target.checked)}
            />
            Published on storefront
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPageModal(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Save page</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
