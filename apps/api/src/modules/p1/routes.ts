import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import {
  requireAuth,
  requireAnyPermission,
  requirePermission,
} from "../auth/middleware.js";
import { InventoryService } from "../inventory/service.js";

export async function registerP1Routes(app: FastifyInstance): Promise<void> {
  const db = app.ctx.sqlite;
  const invService = new InventoryService(db);

  app.get("/api/v1/me/wishlist", { preHandler: requireAuth() }, async (req) => {
    const items = await db.all(
      `SELECT p.id, p.name, p.slug,
              (SELECT MIN(price_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS price_paise,
              (SELECT MIN(mrp_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS mrp_paise,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS image_url
         FROM wishlist_items wi
         JOIN products p ON p.id = wi.product_id
        WHERE wi.user_id = ?
        ORDER BY wi.created_at DESC`,
      req.auth!.userId,
    );
    return { items };
  });

  app.put(
    "/api/v1/me/wishlist/:productId",
    { preHandler: requireAuth() },
    async (req) => {
      const { productId } = z
        .object({ productId: z.string().min(1) })
        .parse(req.params);
      await db.run(
        `INSERT OR IGNORE INTO wishlist_items (user_id, product_id) VALUES (?, ?)`,
        req.auth!.userId,
        productId,
      );
      return { saved: true };
    },
  );

  app.delete(
    "/api/v1/me/wishlist/:productId",
    { preHandler: requireAuth() },
    async (req) => {
      const { productId } = z
        .object({ productId: z.string().min(1) })
        .parse(req.params);
      await db.run(
        `DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?`,
        req.auth!.userId,
        productId,
      );
      return { removed: true };
    },
  );

  app.post(
    "/api/v1/me/reviews",
    { preHandler: requireAuth() },
    async (req, reply) => {
      const body = z
        .object({
          orderItemId: z.string().min(1),
          rating: z.number().int().min(1).max(5),
          title: z.string().trim().max(120).optional(),
          body: z.string().trim().max(1500).optional(),
        })
        .strict()
        .parse(req.body);

      const oi = await db.get<{
        id: string;
        product_id: string;
        user_id: string;
        status: string;
      }>(
        `SELECT oi.id, pv.product_id, o.user_id, o.status
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         JOIN product_variants pv ON pv.id = oi.variant_id
        WHERE oi.id = ? AND o.user_id = ?`,
        body.orderItemId,
        req.auth!.userId,
      );

      if (!oi) throw Errors.notFound("Purchased item not found");
      if (oi.status !== "delivered" && oi.status !== "partially_returned") {
        throw Errors.businessRule(
          "Only verified purchasers with delivered orders can leave a review.",
        );
      }

      const id = newId();
      try {
        await db.run(
          `INSERT INTO reviews (id, product_id, user_id, order_item_id, rating, title, body, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
          id,
          oi.product_id,
          req.auth!.userId,
          oi.id,
          body.rating,
          body.title ?? null,
          body.body ?? null,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("UNIQUE")) {
          throw Errors.conflict("You have already reviewed this item.");
        }
        throw err;
      }

      return reply.code(201).send({ id, status: "pending" });
    },
  );

  app.get(
    "/api/v1/admin/reviews",
    { preHandler: requirePermission("catalog:write") },
    async () => {
      const items = await db.all(
        `SELECT r.*, p.name AS product_name, u.name AS customer_name, u.email AS customer_email
           FROM reviews r
           JOIN products p ON p.id = r.product_id
           JOIN users u ON u.id = r.user_id
          ORDER BY r.created_at DESC`,
      );
      return { items };
    },
  );

  app.patch(
    "/api/v1/admin/reviews/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const { status } = z
        .object({ status: z.enum(["published", "hidden"]) })
        .parse(req.body);
      const res = await db.run(
        `UPDATE reviews SET status = ? WHERE id = ?`,
        status,
        id,
      );
      if (res.changes === 0) throw Errors.notFound("Review not found");
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "review.moderated",
        entityType: "review",
        entityId: id,
        after: { status },
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { updated: true };
    },
  );

  app.delete(
    "/api/v1/admin/reviews/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get(`SELECT * FROM reviews WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Review not found");
      await db.run(`DELETE FROM reviews WHERE id = ?`, id);
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "review.deleted",
        entityType: "review",
        entityId: id,
        before: existing,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { deleted: true };
    },
  );

  app.get(
    "/api/v1/admin/customers",
    { preHandler: requirePermission("customers:read") },
    async (req) => {
      const { search } = z
        .object({ search: z.string().optional() })
        .parse(req.query);
      const items = await db.all(
        `SELECT u.id, u.email, u.name, u.phone, u.status, u.created_at, u.last_login_at,
                (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.status NOT IN ('pending_payment','cancelled')) AS order_count,
                (SELECT COALESCE(SUM(o.total_paise), 0) FROM orders o WHERE o.user_id = u.id AND o.status NOT IN ('pending_payment','cancelled')) AS lifetime_value_paise
           FROM users u
          WHERE u.role = 'customer'
            AND (? IS NULL OR u.email LIKE '%' || ? || '%' OR u.name LIKE '%' || ? || '%' OR u.phone LIKE '%' || ? || '%')
          ORDER BY lifetime_value_paise DESC`,
        search ?? null,
        search ?? null,
        search ?? null,
        search ?? null,
      );
      return { items };
    },
  );

  app.post(
    "/api/v1/admin/customers/:id/block",
    { preHandler: requirePermission("customers:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const { blocked } = z.object({ blocked: z.boolean() }).parse(req.body);
      const status = blocked ? "blocked" : "active";
      await db.run(
        `UPDATE users SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
        status,
        id,
      );
      if (blocked) {
        await app.ctx.authRepo.deleteAllUserSessions(id);
      }
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: blocked ? "customer.blocked" : "customer.unblocked",
        entityType: "user",
        entityId: id,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { status };
    },
  );

  app.get("/api/v1/me/export", { preHandler: requireAuth() }, async (req) => {
    const userId = req.auth!.userId;
    const user = await db.get(
      `SELECT id, email, name, phone, created_at FROM users WHERE id = ?`,
      userId,
    );
    const addrs = await db.all(
      `SELECT * FROM addresses WHERE user_id = ?`,
      userId,
    );
    const orders = await db.all(
      `SELECT order_no, status, total_paise, placed_at FROM orders WHERE user_id = ?`,
      userId,
    );
    return { user, addresses: addrs, orders };
  });

  app.get(
    "/api/v1/admin/suppliers",
    { preHandler: requirePermission("inventory:read") },
    async () => ({
      items: await db.all(`SELECT * FROM suppliers ORDER BY name ASC`),
    }),
  );

  app.post(
    "/api/v1/admin/suppliers",
    { preHandler: requirePermission("inventory:write") },
    async (req, reply) => {
      const body = z
        .object({
          name: z.string().min(2).max(120),
          contact: z.string().max(200).optional(),
          gstin: z.string().max(20).optional(),
          notes: z.string().max(400).optional(),
        })
        .strict()
        .parse(req.body);
      const id = newId();
      await db.run(
        `INSERT INTO suppliers (id, name, contact, gstin, notes) VALUES (?, ?, ?, ?, ?)`,
        id,
        body.name,
        body.contact ?? null,
        body.gstin ?? null,
        body.notes ?? null,
      );
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "supplier.created",
        entityType: "supplier",
        entityId: id,
        after: body,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return reply.code(201).send({ id });
    },
  );

  app.get(
    "/api/v1/admin/purchase-orders",
    { preHandler: requirePermission("inventory:read") },
    async () => {
      const pos = await db.all(
        `SELECT po.*, s.name AS supplier_name
           FROM purchase_orders po
           JOIN suppliers s ON s.id = po.supplier_id
          ORDER BY po.id DESC`,
      );
      return { items: pos };
    },
  );

  app.post(
    "/api/v1/admin/purchase-orders",
    { preHandler: requirePermission("inventory:write") },
    async (req, reply) => {
      const body = z
        .object({
          supplierId: z.string().min(1),
          notes: z.string().max(400).optional(),
          items: z
            .array(
              z.object({
                variantId: z.string().min(1),
                qtyOrdered: z.number().int().min(1),
                unitCostPaise: z.number().int().min(0),
              }),
            )
            .min(1),
        })
        .strict()
        .parse(req.body);

      const poId = newId();
      const poNo = `PO-${Date.now().toString().slice(-6)}`;
      const totalPaise = body.items.reduce(
        (s, i) => s + i.qtyOrdered * i.unitCostPaise,
        0,
      );

      await db.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO purchase_orders (id, supplier_id, po_no, status, total_paise, ordered_at, notes)
           VALUES (?, ?, ?, 'ordered', ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), ?)`,
          poId,
          body.supplierId,
          poNo,
          totalPaise,
          body.notes ?? null,
        );

        for (const item of body.items) {
          await tx.run(
            `INSERT INTO purchase_order_items (id, po_id, variant_id, qty_ordered, unit_cost_paise)
             VALUES (?, ?, ?, ?, ?)`,
            newId(),
            poId,
            item.variantId,
            item.qtyOrdered,
            item.unitCostPaise,
          );
        }

        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "po.created",
            entityType: "purchase_order",
            entityId: poId,
            after: { poNo, totalPaise },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return reply.code(201).send({ id: poId, poNo });
    },
  );

  app.post(
    "/api/v1/admin/purchase-orders/:id/receive",
    { preHandler: requirePermission("inventory:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const po = await db.get<{ id: string; po_no: string; status: string }>(
        `SELECT * FROM purchase_orders WHERE id = ?`,
        id,
      );
      if (!po) throw Errors.notFound("Purchase order not found");
      if (po.status === "received")
        throw Errors.conflict("PO already received");

      const items = await db.all<{
        id: string;
        variant_id: string;
        qty_ordered: number;
        qty_received: number;
        unit_cost_paise: number;
      }>(`SELECT * FROM purchase_order_items WHERE po_id = ?`, id);

      for (const item of items) {
        const remaining = item.qty_ordered - item.qty_received;
        if (remaining > 0) {
          await invService.stockIn({
            variantId: item.variant_id,
            qty: remaining,
            unitCostPaise: item.unit_cost_paise,
            refType: "purchase_order",
            refId: id,
            reason: `Received ${po.po_no}`,
            actorId: req.auth!.userId,
          });
          await db.run(
            `UPDATE purchase_order_items SET qty_received = qty_ordered WHERE id = ?`,
            item.id,
          );
        }
      }

      await db.run(
        `UPDATE purchase_orders SET status = 'received' WHERE id = ?`,
        id,
      );
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "po.received",
        entityType: "purchase_order",
        entityId: id,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });

      return { received: true };
    },
  );

  app.delete(
    "/api/v1/admin/purchase-orders/:id",
    { preHandler: requirePermission("inventory:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const po = await db.get<{ id: string; status: string }>(
        `SELECT * FROM purchase_orders WHERE id = ?`,
        id,
      );
      if (!po) throw Errors.notFound("Purchase order not found");
      if (po.status === "received") {
        throw Errors.conflict("Received purchase orders cannot be deleted.");
      }
      await db.transaction(async (tx) => {
        await tx.run(`DELETE FROM purchase_order_items WHERE po_id = ?`, id);
        await tx.run(`DELETE FROM purchase_orders WHERE id = ?`, id);
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "po.deleted",
            entityType: "purchase_order",
            entityId: id,
            before: po,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return { deleted: true };
    },
  );

  app.patch(
    "/api/v1/admin/inventory/thresholds/:variantId",
    { preHandler: requirePermission("inventory:write") },
    async (req) => {
      const { variantId } = z
        .object({ variantId: z.string().min(1) })
        .parse(req.params);
      const { lowStockThreshold } = z
        .object({ lowStockThreshold: z.number().int().min(0).max(10000) })
        .strict()
        .parse(req.body);
      const existing = await db.get<{ low_stock_threshold: number }>(
        `SELECT low_stock_threshold FROM product_variants WHERE id = ?`,
        variantId,
      );
      if (!existing) throw Errors.notFound("Variant not found");
      await db.run(
        `UPDATE product_variants SET low_stock_threshold = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
        lowStockThreshold,
        variantId,
      );
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "inventory.threshold_updated",
        entityType: "product_variant",
        entityId: variantId,
        before: existing,
        after: { lowStockThreshold },
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { updated: true };
    },
  );

  app.get(
    "/api/v1/admin/ops/checklist",
    {
      preHandler: requireAnyPermission([
        "orders:read",
        "inventory:read",
        "returns:manage",
      ]),
    },
    async () => {
      const codVerify =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM orders WHERE status = 'awaiting_verification'`,
          )
        )?.c ?? 0;
      const toPack =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM orders WHERE status = 'confirmed'`,
          )
        )?.c ?? 0;
      const toShip =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM orders WHERE status = 'packed'`,
          )
        )?.c ?? 0;
      const returnsPending =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM returns WHERE status IN ('requested','received')`,
          )
        )?.c ?? 0;
      const lowStock =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM product_variants v JOIN inventory_levels il ON il.variant_id = v.id WHERE v.is_active = 1 AND (il.on_hand - il.reserved) <= v.low_stock_threshold`,
          )
        )?.c ?? 0;
      const pendingReviews =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM reviews WHERE status = 'pending'`,
          )
        )?.c ?? 0;
      const failedWebhooks =
        (
          await db.get<{ c: number }>(
            `SELECT COUNT(*) AS c FROM webhook_events WHERE status = 'failed'`,
          )
        )?.c ?? 0;

      const autoItems = [
        {
          key: "cod_verify",
          label: "COD orders to verify",
          count: codVerify,
          href: "/admin/orders?status=awaiting_verification",
        },
        {
          key: "to_pack",
          label: "Confirmed orders to pack",
          count: toPack,
          href: "/admin/orders?status=confirmed",
        },
        {
          key: "to_ship",
          label: "Packed orders to ship",
          count: toShip,
          href: "/admin/orders?status=packed",
        },
        {
          key: "returns",
          label: "Returns to review or QC",
          count: returnsPending,
          href: "/admin/returns",
        },
        {
          key: "low_stock",
          label: "Low-stock variants to reorder",
          count: lowStock,
          href: "/admin/inventory?lowStockOnly=true",
        },
        {
          key: "reviews",
          label: "Reviews awaiting moderation",
          count: pendingReviews,
          href: "/admin/reviews",
        },
        {
          key: "webhooks",
          label: "Failed webhooks to inspect",
          count: failedWebhooks,
          href: "/admin/system",
        },
      ];

      const manualTasks = await db.all(
        `SELECT * FROM tasks WHERE status = 'open' ORDER BY created_at DESC`,
      );

      return { autoItems, manualTasks };
    },
  );

  app.post(
    "/api/v1/admin/tasks",
    { preHandler: requireAnyPermission(["orders:process", "inventory:write"]) },
    async (req, reply) => {
      const body = z
        .object({
          title: z.string().trim().min(2).max(200),
          dueDate: z.string().optional().nullable(),
          assigneeId: z.string().optional().nullable(),
        })
        .strict()
        .parse(req.body);
      const id = newId();
      await db.run(
        `INSERT INTO tasks (id, title, kind, assignee_id, due_date, status) VALUES (?, ?, 'manual', ?, ?, 'open')`,
        id,
        body.title,
        body.assigneeId ?? null,
        body.dueDate ?? null,
      );
      return reply.code(201).send({ id });
    },
  );

  app.patch(
    "/api/v1/admin/tasks/:id",
    { preHandler: requireAnyPermission(["orders:process", "inventory:write"]) },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const body = z
        .object({
          status: z.enum(["open", "done", "dismissed"]).optional(),
          title: z.string().trim().min(2).max(200).optional(),
        })
        .parse(req.body);
      await db.run(
        `UPDATE tasks SET status = COALESCE(?, status), title = COALESCE(?, title) WHERE id = ?`,
        body.status ?? null,
        body.title ?? null,
        id,
      );
      return { updated: true };
    },
  );

  app.delete(
    "/api/v1/admin/tasks/:id",
    { preHandler: requireAnyPermission(["orders:process", "inventory:write"]) },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get(`SELECT * FROM tasks WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Task not found");
      await db.run(`DELETE FROM tasks WHERE id = ?`, id);
      return { deleted: true };
    },
  );
}
