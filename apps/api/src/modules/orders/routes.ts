import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  calculateOrderQuote,
  canTransitionOrder,
  getAllowedOrderTransitions,
  hasPermission,
  manualOrderCreateSchema,
  orderCostsSchema,
  orderTransitionSchema,
  shipmentCreateSchema,
  type OrderStatus,
} from "@stylish-world/shared";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import { requireAuth, requirePermission } from "../auth/middleware.js";
import { buildShippingSettingsInput } from "../cart/routes.js";
import { InventoryService } from "../inventory/service.js";
import { enqueueOutboxEvent } from "../notifications/outbox.js";
import { getSettingValue } from "../settings/routes.js";
import { allocateInvoiceNumber, allocateOrderNumber } from "./counters.js";
import {
  generateInvoicePdfBuffer,
  generatePackingSlipPdfBuffer,
} from "./invoice-pdf.js";

export async function registerOrderRoutes(app: FastifyInstance): Promise<void> {
  const db = app.ctx.sqlite;
  const invService = new InventoryService(db);

  async function cancelOrderInTx(
    executor: import("../../db/connection.js").SqlExecutor,
    orderId: string,
    actorId: string,
    reason?: string,
  ) {
    const order = await executor.get<{
      id: string;
      order_no: string;
      status: OrderStatus;
      payment_method: string;
      payment_status: string;
      total_paise: number;
      tax_paise: number;
      customer_email: string | null;
    }>(`SELECT * FROM orders WHERE id = ?`, orderId);
    if (!order) throw Errors.notFound("Order not found");

    if (!canTransitionOrder(order.status, "cancelled")) {
      throw Errors.invalidState(
        `Cannot cancel order in status '${order.status}'. Shipped orders must go through returns.`,
        { allowedNext: getAllowedOrderTransitions(order.status) },
      );
    }

    const wasCommitted =
      order.status === "confirmed" || order.status === "packed";
    if (wasCommitted) {
      const items = await executor.all<{
        variant_id: string;
        qty: number;
        unit_cost_paise: number | null;
      }>(
        `SELECT variant_id, qty, unit_cost_paise FROM order_items WHERE order_id = ?`,
        orderId,
      );
      for (const item of items) {
        await invService.restockInTx(
          {
            variantId: item.variant_id,
            qty: item.qty,
            unitCostPaise: item.unit_cost_paise,
            movementType: "correction",
            refType: "order_cancel",
            refId: orderId,
            reason: reason ?? "Order cancelled before shipment",
            actorId,
          },
          executor,
        );
      }
    } else {
      await invService.releaseOrderReservationsInTx(
        orderId,
        "released",
        executor,
      );
    }

    await executor.run(
      `UPDATE coupon_redemptions SET status = 'released' WHERE order_id = ?`,
      orderId,
    );

    await executor.run(
      `UPDATE orders
          SET status = 'cancelled',
              cancelled_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
        WHERE id = ?`,
      orderId,
    );

    if (order.payment_status === "paid" && order.payment_method === "online") {
      await executor.run(
        `INSERT INTO refunds (id, order_id, amount_paise, tax_paise, method, status, created_by)
         VALUES (?, ?, ?, ?, 'original', 'pending', ?)`,
        newId(),
        orderId,
        order.total_paise,
        order.tax_paise,
        actorId,
      );
    }

    if (order.customer_email) {
      await enqueueOutboxEvent(executor, "order_cancelled", {
        orderId,
        orderNo: order.order_no,
        email: order.customer_email,
      });
    }
    return order;
  }

  // ===== Customer Order Routes =====
  app.get("/api/v1/me/orders", { preHandler: requireAuth() }, async (req) => {
    const items = await db.all(
      `SELECT o.id, o.order_no, o.status, o.payment_method, o.payment_status, o.total_paise,
              o.placed_at, o.confirmed_at, o.shipped_at, o.delivered_at, o.cancelled_at,
              (SELECT json_group_array(json_object('productName', oi.product_name, 'imageUrl', oi.image_url, 'qty', oi.qty))
                 FROM order_items oi WHERE oi.order_id = o.id) AS item_previews
         FROM orders o
        WHERE o.user_id = ?
        ORDER BY o.placed_at DESC`,
      req.auth!.userId,
    );
    return { items };
  });

  app.get(
    "/api/v1/me/orders/:orderNo",
    { preHandler: requireAuth() },
    async (req) => {
      const { orderNo } = z
        .object({ orderNo: z.string().min(1) })
        .parse(req.params);
      const order = await db.get<Record<string, unknown>>(
        `SELECT * FROM orders WHERE order_no = ? AND user_id = ?`,
        orderNo,
        req.auth!.userId,
      );
      if (!order) throw Errors.notFound("Order not found");

      const items = await db.all(
        `SELECT id, variant_id, sku, product_name, variant_title, image_url, qty, returned_qty,
                unit_price_paise, discount_paise, line_total_paise, tax_rate_bp, tax_paise, hsn_code
           FROM order_items WHERE order_id = ?`,
        order.id,
      );
      const shipments = await db.all(
        `SELECT * FROM shipments WHERE order_id = ?`,
        order.id,
      );
      const returns = await db.all(
        `SELECT * FROM returns WHERE order_id = ?`,
        order.id,
      );
      const payments = await db.all(
        `SELECT provider, provider_order_id, status, method FROM payments WHERE order_id = ?`,
        order.id,
      );

      const {
        gateway_fee_paise: _g,
        courier_cost_paise: _c,
        packaging_cost_paise: _p,
        ...publicOrder
      } = order;

      return {
        order: {
          ...publicOrder,
          shippingAddress: JSON.parse(order.shipping_address as string),
        },
        items,
        shipments,
        returns,
        payments,
      };
    },
  );

  app.post(
    "/api/v1/me/orders/:orderNo/cancel",
    { preHandler: requireAuth() },
    async (req) => {
      const { orderNo } = z
        .object({ orderNo: z.string().min(1) })
        .parse(req.params);
      const body = z
        .object({ reason: z.string().max(300).optional() })
        .parse(req.body ?? {});

      const found = await db.get<{ id: string }>(
        `SELECT id FROM orders WHERE order_no = ? AND user_id = ?`,
        orderNo,
        req.auth!.userId,
      );
      if (!found) throw Errors.notFound("Order not found");

      await db.transaction((tx) =>
        cancelOrderInTx(tx, found.id, req.auth!.userId, body.reason),
      );
      return { cancelled: true };
    },
  );

  app.get(
    "/api/v1/me/orders/:orderNo/invoice",
    { preHandler: requireAuth() },
    async (req, reply) => {
      const { orderNo } = z
        .object({ orderNo: z.string().min(1) })
        .parse(req.params);
      const order = await db.get<Record<string, unknown>>(
        `SELECT * FROM orders WHERE order_no = ? AND user_id = ?`,
        orderNo,
        req.auth!.userId,
      );
      if (!order) throw Errors.notFound("Order not found");

      const items = await db.all<Record<string, unknown>>(
        `SELECT * FROM order_items WHERE order_id = ?`,
        order.id,
      );
      const store = await getSettingValue<{
        name?: string;
        address?: string;
        gstin?: string;
        stateCode?: string;
      }>(db, "store", {});

      const pdf = await generateInvoicePdfBuffer({
        storeName: store.name ?? "Stylish World",
        storeAddress: store.address ?? "Ahmedabad, Gujarat",
        storeGstin: store.gstin ?? app.ctx.env.STORE_GSTIN,
        storeStateCode: store.stateCode ?? app.ctx.env.STORE_STATE_CODE,
        orderNo: String(order.order_no),
        invoiceNo: order.invoice_no as string | null,
        invoiceDate: order.invoice_date as string | null,
        placedAt: String(order.placed_at),
        paymentMethod: String(order.payment_method),
        paymentStatus: String(order.payment_status),
        supplyStateCode: String(order.supply_state_code),
        shippingAddress: JSON.parse(String(order.shipping_address)),
        items: items.map((i) => ({
          sku: String(i.sku),
          productName: String(i.product_name),
          variantTitle: i.variant_title as string | null,
          hsnCode: i.hsn_code as string | null,
          qty: Number(i.qty),
          unitPricePaise: Number(i.unit_price_paise),
          discountPaise: Number(i.discount_paise),
          lineTotalPaise: Number(i.line_total_paise),
          taxRateBp: Number(i.tax_rate_bp),
          taxPaise: Number(i.tax_paise),
        })),
        subtotalPaise: Number(order.subtotal_paise),
        discountPaise: Number(order.discount_paise),
        shippingPaise: Number(order.shipping_paise),
        codFeePaise: Number(order.cod_fee_paise),
        taxPaise: Number(order.tax_paise),
        totalPaise: Number(order.total_paise),
      });

      return reply
        .header("Content-Type", "application/pdf")
        .header(
          "Content-Disposition",
          `inline; filename="invoice-${orderNo}.pdf"`,
        )
        .send(pdf);
    },
  );

  // ===== Admin Order Routes =====
  app.get(
    "/api/v1/admin/orders",
    { preHandler: requirePermission("orders:read") },
    async (req) => {
      const q = z
        .object({
          status: z.string().optional(),
          paymentMethod: z.string().optional(),
          channel: z.string().optional(),
          search: z.string().optional(),
          limit: z.coerce.number().int().min(1).max(100).default(50),
        })
        .parse(req.query);

      const items = await db.all(
        `SELECT o.id, o.order_no, o.channel, o.status, o.payment_method, o.payment_status,
                o.total_paise, o.customer_email, o.customer_phone, o.placed_at, o.confirmed_at,
                json_extract(o.shipping_address, '$.fullName') AS customer_name,
                (SELECT awb FROM shipments s WHERE s.order_id = o.id LIMIT 1) AS awb
           FROM orders o
          WHERE (? IS NULL OR o.status = ?)
            AND (? IS NULL OR o.payment_method = ?)
            AND (? IS NULL OR o.channel = ?)
            AND (? IS NULL OR o.order_no LIKE '%' || ? || '%' OR o.customer_phone LIKE '%' || ? || '%' OR o.customer_email LIKE '%' || ? || '%' OR json_extract(o.shipping_address, '$.fullName') LIKE '%' || ? || '%')
          ORDER BY o.placed_at DESC, o.id DESC
          LIMIT ?`,
        q.status ?? null,
        q.status ?? null,
        q.paymentMethod ?? null,
        q.paymentMethod ?? null,
        q.channel ?? null,
        q.channel ?? null,
        q.search ?? null,
        q.search ?? null,
        q.search ?? null,
        q.search ?? null,
        q.search ?? null,
        q.limit,
      );

      return { items };
    },
  );

  app.get(
    "/api/v1/admin/orders/:id",
    { preHandler: requirePermission("orders:read") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const order = await db.get<Record<string, unknown>>(
        `SELECT * FROM orders WHERE id = ?`,
        id,
      );
      if (!order) throw Errors.notFound("Order not found");

      const canReadCost = hasPermission(req.auth!.role, "cost:read");
      const items = (
        await db.all<Record<string, unknown>>(
          `SELECT * FROM order_items WHERE order_id = ?`,
          id,
        )
      ).map((item) => {
        if (!canReadCost) {
          const { unit_cost_paise: _u, ...rest } = item;
          return rest;
        }
        return item;
      });

      const shipments = await db.all(
        `SELECT * FROM shipments WHERE order_id = ?`,
        id,
      );
      const payments = await db.all(
        `SELECT * FROM payments WHERE order_id = ?`,
        id,
      );
      const refunds = await db.all(
        `SELECT * FROM refunds WHERE order_id = ?`,
        id,
      );
      const returns = await db.all(
        `SELECT * FROM returns WHERE order_id = ?`,
        id,
      );

      const safeOrder = canReadCost
        ? order
        : (() => {
            const {
              gateway_fee_paise: _g,
              courier_cost_paise: _c,
              packaging_cost_paise: _p,
              ...rest
            } = order;
            return rest;
          })();

      return {
        order: {
          ...safeOrder,
          shippingAddress: JSON.parse(String(order.shipping_address)),
        },
        items,
        shipments,
        payments,
        refunds,
        returns,
        allowedTransitions: getAllowedOrderTransitions(
          order.status as OrderStatus,
        ),
      };
    },
  );

  app.post(
    "/api/v1/admin/orders/:id/transition",
    { preHandler: requirePermission("orders:process") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const input = orderTransitionSchema.parse(req.body);

      await db.transaction(async (tx) => {
        const order = await tx.get<{
          id: string;
          order_no: string;
          status: OrderStatus;
          payment_method: string;
          customer_email: string | null;
          total_paise: number;
          invoice_no: string | null;
        }>(`SELECT * FROM orders WHERE id = ?`, id);
        if (!order) throw Errors.notFound("Order not found");

        if (!canTransitionOrder(order.status, input.toStatus)) {
          throw Errors.invalidState(
            `Invalid status jump from '${order.status}' to '${input.toStatus}'`,
            { allowedNext: getAllowedOrderTransitions(order.status) },
          );
        }

        if (input.toStatus === "cancelled") {
          await cancelOrderInTx(tx, id, req.auth!.userId, input.reason);
        } else if (
          order.status === "awaiting_verification" &&
          input.toStatus === "confirmed"
        ) {
          await invService.commitOrderReservationsInTx(
            id,
            req.auth!.userId,
            tx,
          );
          const store = await getSettingValue<{ invoicePrefix?: string }>(
            tx,
            "store",
            {},
          );
          const inv = await allocateInvoiceNumber(
            tx,
            store.invoicePrefix ?? "SW",
          );
          await tx.run(
            `UPDATE orders
                SET status = 'confirmed',
                    invoice_no = COALESCE(invoice_no, ?),
                    invoice_date = COALESCE(invoice_date, ?),
                    confirmed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
                    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
              WHERE id = ?`,
            inv.invoiceNo,
            inv.invoiceDate,
            id,
          );
          if (order.customer_email) {
            await enqueueOutboxEvent(tx, "order_confirmed", {
              orderId: id,
              orderNo: order.order_no,
              email: order.customer_email,
              totalPaise: order.total_paise,
            });
          }
        } else if (input.toStatus === "delivered") {
          await tx.run(
            `UPDATE orders
                SET status = 'delivered',
                    payment_status = CASE WHEN payment_method = 'cod' THEN 'paid' ELSE payment_status END,
                    delivered_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
                    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
              WHERE id = ?`,
            id,
          );
          await tx.run(
            `UPDATE shipments SET status = 'delivered', delivered_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE order_id = ?`,
            id,
          );
          if (order.customer_email) {
            await enqueueOutboxEvent(tx, "order_delivered", {
              orderId: id,
              orderNo: order.order_no,
              email: order.customer_email,
            });
          }
        } else if (input.toStatus === "rto") {
          await tx.run(
            `UPDATE orders SET status = 'rto', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
            id,
          );
          await tx.run(
            `UPDATE shipments SET status = 'rto_received' WHERE order_id = ?`,
            id,
          );
        } else {
          await tx.run(
            `UPDATE orders SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
            input.toStatus,
            id,
          );
        }

        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "order.transition",
            entityType: "order",
            entityId: id,
            before: { status: order.status },
            after: { status: input.toStatus, reason: input.reason },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });

      return { updated: true, status: input.toStatus };
    },
  );

  app.post(
    "/api/v1/admin/orders/:id/shipment",
    { preHandler: requirePermission("orders:process") },
    async (req, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const input = shipmentCreateSchema.parse(req.body);

      const shipmentId = await db.transaction(async (tx) => {
        const order = await tx.get<{
          id: string;
          order_no: string;
          status: OrderStatus;
          customer_email: string | null;
        }>(`SELECT * FROM orders WHERE id = ?`, id);
        if (!order) throw Errors.notFound("Order not found");

        if (order.status !== "packed" && order.status !== "confirmed") {
          throw Errors.invalidState(
            `Order must be confirmed or packed to add shipment`,
          );
        }

        const shipId = newId();
        await tx.run(
          `INSERT INTO shipments (id, order_id, courier, awb, tracking_url, weight_g, cost_paise, status, shipped_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'picked_up', strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
          shipId,
          id,
          input.courier,
          input.awb,
          input.trackingUrl ?? null,
          input.weightG ?? null,
          input.costPaise ?? null,
        );

        await tx.run(
          `UPDATE orders
              SET status = 'shipped',
                  courier_cost_paise = COALESCE(?, courier_cost_paise),
                  shipped_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
                  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE id = ?`,
          input.costPaise ?? null,
          id,
        );

        if (order.customer_email) {
          await enqueueOutboxEvent(tx, "order_shipped", {
            orderId: id,
            orderNo: order.order_no,
            email: order.customer_email,
            courier: input.courier,
            awb: input.awb,
            trackingUrl: input.trackingUrl ?? null,
          });
        }

        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "order.shipped",
            entityType: "order",
            entityId: id,
            after: input,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );

        return shipId;
      });

      return reply.code(201).send({ id: shipmentId, status: "shipped" });
    },
  );

  app.patch(
    "/api/v1/admin/orders/:id/costs",
    { preHandler: requirePermission("orders:process") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const input = orderCostsSchema.parse(req.body);
      const existing = await db.get(
        `SELECT gateway_fee_paise, courier_cost_paise, packaging_cost_paise FROM orders WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("Order not found");

      await db.run(
        `UPDATE orders
            SET gateway_fee_paise = COALESCE(?, gateway_fee_paise),
                courier_cost_paise = COALESCE(?, courier_cost_paise),
                packaging_cost_paise = COALESCE(?, packaging_cost_paise),
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE id = ?`,
        input.gatewayFeePaise ?? null,
        input.courierCostPaise ?? null,
        input.packagingCostPaise ?? null,
        id,
      );

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "order.costs_updated",
        entityType: "order",
        entityId: id,
        before: existing,
        after: input,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { updated: true };
    },
  );

  app.post(
    "/api/v1/admin/orders/:id/notes",
    { preHandler: requirePermission("orders:process") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const { notes } = z
        .object({ notes: z.string().max(1000) })
        .parse(req.body);
      const existing = await db.get(
        `SELECT notes FROM orders WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("Order not found");
      await db.run(
        `UPDATE orders SET notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
        notes,
        id,
      );
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "order.notes_updated",
        entityType: "order",
        entityId: id,
        before: existing,
        after: { notes },
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { updated: true };
    },
  );

  app.get(
    "/api/v1/admin/orders/:id/invoice",
    { preHandler: requirePermission("orders:read") },
    async (req, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const order = await db.get<Record<string, unknown>>(
        `SELECT * FROM orders WHERE id = ?`,
        id,
      );
      if (!order) throw Errors.notFound("Order not found");
      const items = await db.all<Record<string, unknown>>(
        `SELECT * FROM order_items WHERE order_id = ?`,
        id,
      );
      const store = await getSettingValue<{
        name?: string;
        address?: string;
        gstin?: string;
        stateCode?: string;
      }>(db, "store", {});
      const pdf = await generateInvoicePdfBuffer({
        storeName: store.name ?? "Stylish World",
        storeAddress: store.address ?? "Ahmedabad, Gujarat",
        storeGstin: store.gstin ?? app.ctx.env.STORE_GSTIN,
        storeStateCode: store.stateCode ?? app.ctx.env.STORE_STATE_CODE,
        orderNo: String(order.order_no),
        invoiceNo: order.invoice_no as string | null,
        invoiceDate: order.invoice_date as string | null,
        placedAt: String(order.placed_at),
        paymentMethod: String(order.payment_method),
        paymentStatus: String(order.payment_status),
        supplyStateCode: String(order.supply_state_code),
        shippingAddress: JSON.parse(String(order.shipping_address)),
        items: items.map((i) => ({
          sku: String(i.sku),
          productName: String(i.product_name),
          variantTitle: i.variant_title as string | null,
          hsnCode: i.hsn_code as string | null,
          qty: Number(i.qty),
          unitPricePaise: Number(i.unit_price_paise),
          discountPaise: Number(i.discount_paise),
          lineTotalPaise: Number(i.line_total_paise),
          taxRateBp: Number(i.tax_rate_bp),
          taxPaise: Number(i.tax_paise),
        })),
        subtotalPaise: Number(order.subtotal_paise),
        discountPaise: Number(order.discount_paise),
        shippingPaise: Number(order.shipping_paise),
        codFeePaise: Number(order.cod_fee_paise),
        taxPaise: Number(order.tax_paise),
        totalPaise: Number(order.total_paise),
      });
      return reply
        .header("Content-Type", "application/pdf")
        .header(
          "Content-Disposition",
          `inline; filename="invoice-${String(order.order_no)}.pdf"`,
        )
        .send(pdf);
    },
  );

  app.get(
    "/api/v1/admin/orders/:id/packing-slip",
    { preHandler: requirePermission("orders:read") },
    async (req, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const order = await db.get<Record<string, unknown>>(
        `SELECT * FROM orders WHERE id = ?`,
        id,
      );
      if (!order) throw Errors.notFound("Order not found");
      const items = await db.all<Record<string, unknown>>(
        `SELECT * FROM order_items WHERE order_id = ?`,
        id,
      );
      const store = await getSettingValue<{ name?: string }>(db, "store", {});
      const pdf = await generatePackingSlipPdfBuffer({
        storeName: store.name ?? "Stylish World",
        orderNo: String(order.order_no),
        placedAt: String(order.placed_at),
        paymentMethod: String(order.payment_method),
        totalPaise: Number(order.total_paise),
        shippingAddress: JSON.parse(String(order.shipping_address)),
        items: items.map((i) => ({
          sku: String(i.sku),
          productName: String(i.product_name),
          variantTitle: i.variant_title as string | null,
          qty: Number(i.qty),
        })),
      });
      return reply
        .header("Content-Type", "application/pdf")
        .header(
          "Content-Disposition",
          `inline; filename="packing-slip-${String(order.order_no)}.pdf"`,
        )
        .send(pdf);
    },
  );

  app.post(
    "/api/v1/admin/orders/:id/cancel",
    { preHandler: requirePermission("orders:process") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const body = z
        .object({ reason: z.string().max(300).optional() })
        .parse(req.body ?? {});
      await db.transaction(async (tx) => {
        const order = await cancelOrderInTx(
          tx,
          id,
          req.auth!.userId,
          body.reason,
        );
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "order.cancelled",
            entityType: "order",
            entityId: id,
            after: { reason: body.reason ?? "Cancelled by staff" },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
        return order;
      });
      return { cancelled: true };
    },
  );

  // P1: Manual / Offline Order creation (App_Flow §5.9)
  app.post(
    "/api/v1/admin/orders",
    { preHandler: requirePermission("orders:process") },
    async (req, reply) => {
      const input = manualOrderCreateSchema.parse(req.body);
      const settings = await buildShippingSettingsInput(app);
      const store = await getSettingValue<{ invoicePrefix?: string }>(
        db,
        "store",
        {},
      );

      const orderId = newId();
      const created = await db.transaction(async (tx) => {
        const variantRows = [];
        for (const item of input.items) {
          const v = await tx.get<{
            id: string;
            sku: string;
            price_paise: number;
            option_values: string;
            weight_g: number | null;
            product_id: string;
            product_name: string;
            category_id: string;
            brand_id: string | null;
            tax_rate_bp: number;
            hsn_code: string | null;
          }>(
            `SELECT v.id, v.sku, v.price_paise, v.option_values, v.weight_g,
                    p.id AS product_id, p.name AS product_name, p.category_id, p.brand_id, p.tax_rate_bp, p.hsn_code
               FROM product_variants v
               JOIN products p ON p.id = v.product_id
              WHERE v.id = ?`,
            item.variantId,
          );
          if (!v) throw Errors.notFound(`Variant ${item.variantId} not found`);
          const opts = JSON.parse(v.option_values) as Record<string, string>;
          variantRows.push({
            meta: v,
            qty: item.qty,
            unitPricePaise: item.overridePricePaise ?? v.price_paise,
            variantTitle: Object.entries(opts)
              .map(([k, val]) => `${k}: ${val}`)
              .join(", "),
          });
        }

        const quote = calculateOrderQuote({
          lines: variantRows.map((r) => ({
            variantId: r.meta.id,
            productId: r.meta.product_id,
            categoryId: r.meta.category_id,
            brandId: r.meta.brand_id,
            sku: r.meta.sku,
            productName: r.meta.product_name,
            variantTitle: r.variantTitle || null,
            qty: r.qty,
            unitPricePaise: r.unitPricePaise,
            taxRateBp: r.meta.tax_rate_bp,
            hsnCode: r.meta.hsn_code,
            weightG: r.meta.weight_g,
          })),
          coupon: null,
          supplyStateCode: input.shippingAddress.stateCode,
          paymentMethod: input.paymentMethod,
          settings,
        });

        const orderNo = await allocateOrderNumber(
          tx,
          store.invoicePrefix ?? "SW",
        );
        const inv = await allocateInvoiceNumber(
          tx,
          store.invoicePrefix ?? "SW",
        );

        await tx.run(
          `INSERT INTO orders (
            id, order_no, channel, status, payment_method, payment_status,
            subtotal_paise, discount_paise, shipping_paise, shipping_tax_paise,
            cod_fee_paise, cod_fee_tax_paise, total_paise, tax_paise,
            cgst_paise, sgst_paise, igst_paise,
            customer_email, customer_phone, shipping_address, supply_state_code,
            invoice_no, invoice_date, notes, confirmed_at
          ) VALUES (?, ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
          orderId,
          orderNo,
          input.channel,
          input.paymentMethod,
          input.markPaid ? "paid" : "pending",
          quote.subtotalPaise,
          quote.discountPaise,
          quote.shippingPaise,
          quote.shippingTaxPaise,
          quote.codFeePaise,
          quote.codFeeTaxPaise,
          quote.totalPaise,
          quote.taxPaise,
          quote.cgstPaise,
          quote.sgstPaise,
          quote.igstPaise,
          input.customerEmail ?? null,
          input.customerPhone,
          JSON.stringify(input.shippingAddress),
          input.shippingAddress.stateCode,
          inv.invoiceNo,
          inv.invoiceDate,
          input.notes ?? null,
        );

        for (let i = 0; i < quote.lines.length; i++) {
          const ql = quote.lines[i]!;
          const row = variantRows[i]!;
          await tx.run(
            `INSERT INTO order_items (id, order_id, variant_id, sku, product_name, variant_title, qty, unit_price_paise, discount_paise, line_total_paise, tax_rate_bp, tax_paise, hsn_code)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            newId(),
            orderId,
            ql.variantId,
            row.meta.sku,
            row.meta.product_name,
            row.variantTitle || null,
            ql.qty,
            ql.unitPricePaise,
            ql.discountPaise,
            ql.lineTotalPaise,
            ql.taxRateBp,
            ql.taxPaise,
            ql.hsnCode,
          );
        }

        await invService.reserveStockInTx(
          quote.lines.map((l) => ({ variantId: l.variantId, qty: l.qty })),
          "order",
          orderId,
          new Date(Date.now() + 60_000).toISOString(),
          tx,
        );
        await invService.commitOrderReservationsInTx(
          orderId,
          req.auth!.userId,
          tx,
        );

        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "order.manual_created",
            entityType: "order",
            entityId: orderId,
            after: {
              orderNo,
              channel: input.channel,
              totalPaise: quote.totalPaise,
            },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );

        return { id: orderId, orderNo, totalPaise: quote.totalPaise };
      });

      return reply.code(201).send(created);
    },
  );

  // P1: Bulk pack action
  app.post(
    "/api/v1/admin/orders/bulk-pack",
    { preHandler: requirePermission("orders:process") },
    async (req) => {
      const { orderIds } = z
        .object({ orderIds: z.array(z.string().min(1)).min(1) })
        .parse(req.body);
      let packedCount = 0;
      await db.transaction(async (tx) => {
        for (const oid of orderIds) {
          const res = await tx.run(
            `UPDATE orders SET status = 'packed', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
              WHERE id = ? AND status = 'confirmed'`,
            oid,
          );
          packedCount += res.changes;
        }
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "orders.bulk_packed",
            entityType: "order",
            after: { orderIds, packedCount },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return { packedCount };
    },
  );
}
