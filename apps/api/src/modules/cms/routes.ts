import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import { sanitizeRichText } from "../../lib/sanitize.js";
import { requirePermission } from "../auth/middleware.js";

export async function registerCmsRoutes(app: FastifyInstance): Promise<void> {
  const db = app.ctx.sqlite;

  app.get("/api/v1/cms/home", async () => {
    const now = new Date().toISOString();
    const blocks = await db.all<{
      id: string;
      placement: string;
      type: string;
      payload: string;
      sort_order: number;
    }>(
      `SELECT * FROM cms_blocks
        WHERE is_active = 1
          AND (starts_at IS NULL OR starts_at <= ?)
          AND (ends_at IS NULL OR ends_at >= ?)
        ORDER BY sort_order ASC`,
      now,
      now,
    );

    const parsedBlocks = blocks.map((b) => ({
      id: b.id,
      placement: b.placement,
      type: b.type,
      sortOrder: b.sort_order,
      payload: JSON.parse(b.payload),
    }));

    const newArrivals = await db.all(
      `SELECT p.id, p.name, p.slug, p.tags,
              c.slug AS category_slug, c.name AS category_name,
              (SELECT MIN(price_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS price_paise,
              (SELECT MIN(mrp_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS mrp_paise,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS image_url
         FROM products p
         JOIN categories c ON c.id = p.category_id
        WHERE p.status = 'active'
        ORDER BY p.created_at DESC
        LIMIT 4`,
    );

    const bestSellers = await db.all(
      `SELECT p.id, p.name, p.slug, p.tags,
              c.slug AS category_slug, c.name AS category_name,
              (SELECT MIN(price_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS price_paise,
              (SELECT MIN(mrp_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS mrp_paise,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS image_url
         FROM products p
         JOIN categories c ON c.id = p.category_id
        WHERE p.status = 'active'
        ORDER BY (SELECT COALESCE(SUM(oi.qty), 0) FROM order_items oi JOIN product_variants pv2 ON pv2.id = oi.variant_id WHERE pv2.product_id = p.id) DESC, p.created_at ASC
        LIMIT 4`,
    );

    return { blocks: parsedBlocks, newArrivals, bestSellers };
  });

  app.get("/api/v1/cms/pages/:slug", async (req) => {
    const { slug } = z.object({ slug: z.string().min(1) }).parse(req.params);
    const page = await db.get(
      `SELECT * FROM pages WHERE slug = ? AND is_published = 1`,
      slug,
    );
    if (!page) throw Errors.notFound("Page not found");
    return { page };
  });

  app.post("/api/v1/cms/newsletter", async (req, reply) => {
    const { email } = z
      .object({ email: z.string().trim().email().toLowerCase() })
      .parse(req.body);
    await db.run(
      `INSERT INTO newsletter_subscribers (id, email, status) VALUES (?, ?, 'subscribed')
       ON CONFLICT(email) DO UPDATE SET status = 'subscribed'`,
      newId(),
      email,
    );
    return reply.code(201).send({ subscribed: true });
  });

  app.get(
    "/api/v1/admin/cms/blocks",
    { preHandler: requirePermission("cms:write") },
    async () => {
      const blocks = await db.all(
        `SELECT * FROM cms_blocks ORDER BY placement ASC, sort_order ASC`,
      );
      return { items: blocks };
    },
  );

  app.post(
    "/api/v1/admin/cms/blocks",
    { preHandler: requirePermission("cms:write") },
    async (req, reply) => {
      const body = z
        .object({
          placement: z.string().min(1),
          type: z.string().min(1),
          payload: z.record(z.unknown()),
          sortOrder: z.number().int().default(0),
          isActive: z.boolean().default(true),
        })
        .strict()
        .parse(req.body);
      const id = newId();
      await db.run(
        `INSERT INTO cms_blocks (id, placement, type, payload, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        body.placement,
        body.type,
        JSON.stringify(body.payload),
        body.sortOrder,
        body.isActive ? 1 : 0,
      );

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "cms.block_created",
        entityType: "cms_block",
        entityId: id,
        after: body,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return reply.code(201).send({ id });
    },
  );

  app.patch(
    "/api/v1/admin/cms/blocks/:id",
    { preHandler: requirePermission("cms:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const body = z
        .object({
          payload: z.record(z.unknown()).optional(),
          sortOrder: z.number().int().optional(),
          isActive: z.boolean().optional(),
        })
        .strict()
        .parse(req.body);

      const existing = await db.get(
        `SELECT * FROM cms_blocks WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("CMS block not found");

      await db.run(
        `UPDATE cms_blocks
          SET payload = COALESCE(?, payload),
              sort_order = COALESCE(?, sort_order),
              is_active = COALESCE(?, is_active)
        WHERE id = ?`,
        body.payload ? JSON.stringify(body.payload) : null,
        body.sortOrder ?? null,
        body.isActive === undefined ? null : body.isActive ? 1 : 0,
        id,
      );
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "cms.block_updated",
        entityType: "cms_block",
        entityId: id,
        before: existing,
        after: body,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { updated: true };
    },
  );

  app.delete(
    "/api/v1/admin/cms/blocks/:id",
    { preHandler: requirePermission("cms:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get(
        `SELECT * FROM cms_blocks WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("CMS block not found");
      await db.run(`DELETE FROM cms_blocks WHERE id = ?`, id);
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "cms.block_deleted",
        entityType: "cms_block",
        entityId: id,
        before: existing,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { deleted: true };
    },
  );

  app.get(
    "/api/v1/admin/cms/pages",
    { preHandler: requirePermission("cms:write") },
    async () => {
      return {
        items: await db.all(`SELECT * FROM pages ORDER BY slug ASC`),
      };
    },
  );

  app.post(
    "/api/v1/admin/cms/pages",
    { preHandler: requirePermission("cms:write") },
    async (req, reply) => {
      const body = z
        .object({
          slug: z
            .string()
            .trim()
            .min(1)
            .max(100)
            .regex(/^[a-z0-9-]+$/),
          title: z.string().trim().min(1).max(200),
          body: z.string().min(1),
          isPublished: z.boolean().default(true),
        })
        .strict()
        .parse(req.body);
      const id = newId();
      try {
        await db.run(
          `INSERT INTO pages (id, slug, title, body, is_published) VALUES (?, ?, ?, ?, ?)`,
          id,
          body.slug,
          body.title,
          sanitizeRichText(body.body) ?? "",
          body.isPublished ? 1 : 0,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("UNIQUE")) {
          throw Errors.conflict(`Page slug "${body.slug}" already exists`);
        }
        throw err;
      }
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "cms.page_created",
        entityType: "page",
        entityId: id,
        after: { slug: body.slug, title: body.title },
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return reply.code(201).send({ id });
    },
  );

  app.patch(
    "/api/v1/admin/cms/pages/:id",
    { preHandler: requirePermission("cms:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const body = z
        .object({
          title: z.string().min(1).optional(),
          body: z.string().min(1).optional(),
          isPublished: z.boolean().optional(),
        })
        .strict()
        .parse(req.body);

      const existing = await db.get(`SELECT * FROM pages WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Page not found");

      await db.run(
        `UPDATE pages
          SET title = COALESCE(?, title),
              body = COALESCE(?, body),
              is_published = COALESCE(?, is_published),
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
        WHERE id = ?`,
        body.title ?? null,
        body.body ? sanitizeRichText(body.body) : null,
        body.isPublished === undefined ? null : body.isPublished ? 1 : 0,
        id,
      );
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "cms.page_updated",
        entityType: "page",
        entityId: id,
        before: existing,
        after: body,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { updated: true };
    },
  );

  app.delete(
    "/api/v1/admin/cms/pages/:id",
    { preHandler: requirePermission("cms:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get(`SELECT * FROM pages WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Page not found");
      await db.run(`DELETE FROM pages WHERE id = ?`, id);
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "cms.page_deleted",
        entityType: "page",
        entityId: id,
        before: existing,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { deleted: true };
    },
  );
}
