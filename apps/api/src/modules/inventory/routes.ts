import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  hasPermission,
  stockAdjustSchema,
  stockInSchema,
} from "@stylish-world/shared";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import { requirePermission } from "../auth/middleware.js";
import { InventoryService } from "./service.js";

export async function registerInventoryRoutes(
  app: FastifyInstance,
): Promise<void> {
  const invService = new InventoryService(app.ctx.sqlite);

  app.get(
    "/api/v1/admin/inventory",
    { preHandler: requirePermission("inventory:read") },
    async (req) => {
      const q = z
        .object({
          search: z.string().optional(),
          lowStockOnly: z.coerce.boolean().optional(),
        })
        .parse(req.query);

      const canReadCost = hasPermission(req.auth!.role, "cost:read");

      const rows = await app.ctx.sqlite.all<Record<string, unknown>>(
        `SELECT v.id AS variant_id, v.sku, v.option_values, v.price_paise, v.cost_paise,
                v.low_stock_threshold, p.id AS product_id, p.name AS product_name, p.status AS product_status,
                il.on_hand, il.reserved, (il.on_hand - il.reserved) AS available, il.avg_cost_paise
           FROM product_variants v
           JOIN products p ON p.id = v.product_id
           JOIN inventory_levels il ON il.variant_id = v.id
          WHERE (? IS NULL OR p.name LIKE '%' || ? || '%' OR v.sku LIKE '%' || ? || '%')
            AND (? = 0 OR (il.on_hand - il.reserved) <= v.low_stock_threshold)
          ORDER BY (il.on_hand - il.reserved) ASC, p.name ASC`,
        q.search ?? null,
        q.search ?? null,
        q.search ?? null,
        q.lowStockOnly ? 1 : 0,
      );

      const items = rows.map((r) => {
        if (!canReadCost) {
          const { cost_paise: _c, avg_cost_paise: _a, ...rest } = r;
          return rest;
        }
        return r;
      });
      return { items };
    },
  );

  app.get(
    "/api/v1/admin/inventory/ledger",
    { preHandler: requirePermission("inventory:read") },
    async (req) => {
      const q = z
        .object({
          variantId: z.string().optional(),
          limit: z.coerce.number().int().min(1).max(200).default(50),
        })
        .parse(req.query);

      const canReadCost = hasPermission(req.auth!.role, "cost:read");
      const rows = await app.ctx.sqlite.all<Record<string, unknown>>(
        `SELECT m.*, v.sku, p.name AS product_name, u.name AS actor_name
           FROM inventory_movements m
           JOIN product_variants v ON v.id = m.variant_id
           JOIN products p ON p.id = v.product_id
           LEFT JOIN users u ON u.id = m.actor_id
          WHERE (? IS NULL OR m.variant_id = ?)
          ORDER BY m.created_at DESC, m.id DESC
          LIMIT ?`,
        q.variantId ?? null,
        q.variantId ?? null,
        q.limit,
      );

      const items = rows.map((r) => {
        if (!canReadCost) {
          const { unit_cost_paise: _u, ...rest } = r;
          return rest;
        }
        return r;
      });
      return { items };
    },
  );

  app.post(
    "/api/v1/admin/inventory/stock-in",
    { preHandler: requirePermission("inventory:write") },
    async (req, reply) => {
      const input = stockInSchema.parse(req.body);
      const res = await invService.stockIn({
        ...input,
        actorId: req.auth!.userId,
      });

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "inventory.stock_in",
        entityType: "product_variant",
        entityId: input.variantId,
        after: { qty: input.qty, unitCostPaise: input.unitCostPaise, ...res },
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });

      return reply.code(201).send(res);
    },
  );

  app.post(
    "/api/v1/admin/inventory/adjust",
    { preHandler: requirePermission("inventory:write") },
    async (req, reply) => {
      const input = stockAdjustSchema.parse(req.body);
      const res = await invService.adjustStock({
        ...input,
        actorId: req.auth!.userId,
      });

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: `inventory.${input.type}`,
        entityType: "product_variant",
        entityId: input.variantId,
        after: { qtyDelta: input.qtyDelta, reason: input.reason, ...res },
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });

      return reply.code(201).send(res);
    },
  );

  app.get(
    "/api/v1/admin/inventory/stock-counts",
    { preHandler: requirePermission("inventory:read") },
    async () => {
      const counts = await app.ctx.sqlite.all(
        `SELECT * FROM stock_counts ORDER BY created_at DESC LIMIT 50`,
      );
      return { items: counts };
    },
  );

  app.post(
    "/api/v1/admin/inventory/stock-counts",
    { preHandler: requirePermission("inventory:write") },
    async (req, reply) => {
      const body = z
        .object({
          notes: z.string().max(400).optional(),
          items: z
            .array(
              z.object({
                variantId: z.string().min(1),
                countedQty: z.number().int().min(0),
              }),
            )
            .min(1),
        })
        .strict()
        .parse(req.body);

      const countId = newId();
      await app.ctx.sqlite.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO stock_counts (id, status, notes, created_by) VALUES (?, 'draft', ?, ?)`,
          countId,
          body.notes ?? null,
          req.auth!.userId,
        );

        for (const item of body.items) {
          const lvl = await tx.get<{ on_hand: number }>(
            `SELECT on_hand FROM inventory_levels WHERE variant_id = ?`,
            item.variantId,
          );
          if (!lvl)
            throw Errors.notFound(`Variant ${item.variantId} not found`);
          const variance = item.countedQty - lvl.on_hand;
          await tx.run(
            `INSERT INTO stock_count_items (id, count_id, variant_id, system_qty, counted_qty, variance)
             VALUES (?, ?, ?, ?, ?, ?)`,
            newId(),
            countId,
            item.variantId,
            lvl.on_hand,
            item.countedQty,
            variance,
          );
        }

        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "inventory.stock_count_created",
            entityType: "stock_count",
            entityId: countId,
            after: { itemsCount: body.items.length },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });

      return reply.code(201).send({ id: countId });
    },
  );

  app.post(
    "/api/v1/admin/inventory/stock-counts/:id/approve",
    { preHandler: requirePermission("inventory:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      await app.ctx.sqlite.transaction(async (tx) => {
        const count = await tx.get<{ id: string; status: string }>(
          `SELECT * FROM stock_counts WHERE id = ?`,
          id,
        );
        if (!count) throw Errors.notFound("Stock count not found");
        if (count.status === "approved")
          throw Errors.conflict("Stock count already approved");

        const items = await tx.all<{
          variant_id: string;
          counted_qty: number;
          variance: number;
        }>(`SELECT * FROM stock_count_items WHERE count_id = ?`, id);

        for (const item of items) {
          const lvl = await tx.get<{
            on_hand: number;
            reserved: number;
            avg_cost_paise: number;
          }>(
            `SELECT on_hand, reserved, avg_cost_paise FROM inventory_levels WHERE variant_id = ?`,
            item.variant_id,
          );
          if (!lvl) continue;
          const delta = item.counted_qty - lvl.on_hand;
          if (delta === 0) continue;
          if (item.counted_qty < lvl.reserved) {
            throw Errors.businessRule(
              `Counted quantity (${item.counted_qty}) is below reserved (${lvl.reserved})`,
            );
          }
          await tx.run(
            `UPDATE inventory_levels SET on_hand = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE variant_id = ?`,
            item.counted_qty,
            item.variant_id,
          );
          await tx.run(
            `INSERT INTO inventory_movements (id, variant_id, type, qty_delta, unit_cost_paise, ref_type, ref_id, reason, actor_id)
             VALUES (?, ?, 'correction', ?, ?, 'stock_count', ?, 'Cycle count variance approved', ?)`,
            newId(),
            item.variant_id,
            delta,
            lvl.avg_cost_paise,
            id,
            req.auth!.userId,
          );
        }

        await tx.run(
          `UPDATE stock_counts SET status = 'approved', approved_by = ?, approved_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
          req.auth!.userId,
          id,
        );

        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "inventory.stock_count_approved",
            entityType: "stock_count",
            entityId: id,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return { approved: true };
    },
  );
}
