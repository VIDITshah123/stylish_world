import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  canTransitionReturn,
  computeTaxInclusiveGst,
  returnRequestSchema,
  type ReturnStatus,
} from "@stylish-world/shared";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import {
  requireAuth,
  requirePermission,
  requireStepUpAuth,
} from "../auth/middleware.js";
import { InventoryService } from "../inventory/service.js";
import {
  createAdminNotification,
  enqueueOutboxEvent,
} from "../notifications/outbox.js";
import {
  allocateInvoiceNumber,
  allocateOrderNumber,
} from "../orders/counters.js";
import { getSettingValue } from "../settings/routes.js";

export async function registerReturnRoutes(
  app: FastifyInstance,
): Promise<void> {
  const db = app.ctx.sqlite;
  const invService = new InventoryService(db);

  // Customer initiates return or exchange request
  app.post(
    "/api/v1/me/orders/:orderNo/returns",
    { preHandler: requireAuth() },
    async (req, reply) => {
      const { orderNo } = z
        .object({ orderNo: z.string().min(1) })
        .parse(req.params);
      const input = returnRequestSchema.parse(req.body);

      const order = await db.get<{
        id: string;
        order_no: string;
        status: string;
        delivered_at: string | null;
        customer_email: string | null;
      }>(
        `SELECT * FROM orders WHERE order_no = ? AND user_id = ?`,
        orderNo,
        req.auth!.userId,
      );
      if (!order) throw Errors.notFound("Order not found");
      if (
        order.status !== "delivered" &&
        order.status !== "partially_returned"
      ) {
        throw Errors.businessRule(
          "Returns can only be requested after delivery.",
        );
      }

      const retSettings = await getSettingValue<{ defaultWindowDays?: number }>(
        db,
        "returns",
        {},
      );
      const defaultWindowDays = retSettings.defaultWindowDays ?? 7;

      const returnId = newId();
      await db.transaction(async (tx) => {
        for (const reqItem of input.items) {
          const oi = await tx.get<{
            id: string;
            qty: number;
            returned_qty: number;
            returnable: number;
            return_window_days: number | null;
          }>(
            `SELECT oi.*, p.returnable, p.return_window_days
               FROM order_items oi
               JOIN product_variants v ON v.id = oi.variant_id
               JOIN products p ON p.id = v.product_id
              WHERE oi.id = ? AND oi.order_id = ?`,
            reqItem.orderItemId,
            order.id,
          );
          if (!oi) throw Errors.notFound("Order item not found");
          if (oi.returnable === 0) {
            throw Errors.businessRule(
              "One or more selected items are non-returnable.",
            );
          }
          const maxWindow = oi.return_window_days ?? defaultWindowDays;
          if (order.delivered_at) {
            const daysSince =
              (Date.now() - new Date(order.delivered_at).getTime()) /
              (24 * 60 * 60 * 1000);
            if (daysSince > maxWindow) {
              throw Errors.businessRule(
                `The ${maxWindow}-day return window for this item has closed. Please contact support for help.`,
              );
            }
          }
          const remaining = oi.qty - oi.returned_qty;
          if (reqItem.qty > remaining) {
            throw Errors.businessRule(
              `Only ${remaining} unit(s) remaining eligible for return.`,
            );
          }
        }

        await tx.run(
          `INSERT INTO returns (id, order_id, kind, status, reason_code, reason_text, photos)
         VALUES (?, ?, ?, 'requested', ?, ?, ?)`,
          returnId,
          order.id,
          input.kind,
          input.reasonCode,
          input.reasonText ?? null,
          JSON.stringify(input.photos),
        );

        for (const item of input.items) {
          await tx.run(
            `INSERT INTO return_items (id, return_id, order_item_id, qty, exchange_variant_id)
           VALUES (?, ?, ?, ?, ?)`,
            newId(),
            returnId,
            item.orderItemId,
            item.qty,
            item.exchangeVariantId ?? null,
          );
        }

        if (order.customer_email) {
          await enqueueOutboxEvent(tx, "return_requested", {
            orderNo: order.order_no,
            email: order.customer_email,
          });
        }
        await createAdminNotification(tx, {
          kind: "return_requested",
          title: `Return requested for ${order.order_no}`,
          body: `Reason: ${input.reasonCode}`,
          link: "/admin/returns",
        });
      });

      return reply.code(201).send({ id: returnId, status: "requested" });
    },
  );

  app.get(
    "/api/v1/admin/returns",
    { preHandler: requirePermission("returns:manage") },
    async (req) => {
      const q = z.object({ status: z.string().optional() }).parse(req.query);
      const rows = await db.all<Record<string, unknown>>(
        `SELECT r.*, o.order_no, o.payment_method, o.total_paise, o.customer_email
           FROM returns r
           JOIN orders o ON o.id = r.order_id
          WHERE (? IS NULL OR r.status = ?)
          ORDER BY r.requested_at DESC`,
        q.status ?? null,
        q.status ?? null,
      );

      const itemsWithDetails = [];
      for (const r of rows) {
        const retItems = await db.all(
          `SELECT ri.*, oi.sku, oi.product_name, oi.variant_title, oi.line_total_paise, oi.qty AS ordered_qty, oi.unit_cost_paise
             FROM return_items ri
             JOIN order_items oi ON oi.id = ri.order_item_id
            WHERE ri.return_id = ?`,
          r.id,
        );
        itemsWithDetails.push({
          ...r,
          photos: JSON.parse(String(r.photos)),
          items: retItems,
        });
      }
      return { items: itemsWithDetails };
    },
  );

  app.post(
    "/api/v1/admin/returns/:id/approve",
    { preHandler: requirePermission("returns:manage") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      await db.transaction(async (tx) => {
        const ret = await tx.get<{
          id: string;
          status: ReturnStatus;
          order_no: string;
          customer_email: string | null;
        }>(
          `SELECT r.*, o.order_no, o.customer_email FROM returns r JOIN orders o ON o.id = r.order_id WHERE r.id = ?`,
          id,
        );
        if (!ret) throw Errors.notFound("Return not found");
        if (!canTransitionReturn(ret.status, "approved")) {
          throw Errors.invalidState(
            `Cannot approve return in status '${ret.status}'`,
          );
        }
        await tx.run(
          `UPDATE returns SET status = 'approved', decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
          req.auth!.userId,
          id,
        );
        if (ret.customer_email) {
          await enqueueOutboxEvent(tx, "return_decided", {
            orderNo: ret.order_no,
            email: ret.customer_email,
            decision: "approved",
          });
        }
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "return.approved",
            entityType: "return",
            entityId: id,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return { status: "approved" };
    },
  );

  app.post(
    "/api/v1/admin/returns/:id/reject",
    { preHandler: requirePermission("returns:manage") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const { reason } = z
        .object({ reason: z.string().min(2).max(400) })
        .parse(req.body);
      await db.transaction(async (tx) => {
        const ret = await tx.get<{
          id: string;
          status: ReturnStatus;
          order_no: string;
          customer_email: string | null;
        }>(
          `SELECT r.*, o.order_no, o.customer_email FROM returns r JOIN orders o ON o.id = r.order_id WHERE r.id = ?`,
          id,
        );
        if (!ret) throw Errors.notFound("Return not found");
        if (!canTransitionReturn(ret.status, "rejected")) {
          throw Errors.invalidState(
            `Cannot reject return in status '${ret.status}'`,
          );
        }
        await tx.run(
          `UPDATE returns SET status = 'rejected', reason_text = COALESCE(reason_text || ' | ', '') || ?, decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
          reason,
          req.auth!.userId,
          id,
        );
        if (ret.customer_email) {
          await enqueueOutboxEvent(tx, "return_decided", {
            orderNo: ret.order_no,
            email: ret.customer_email,
            decision: "rejected",
          });
        }
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "return.rejected",
            entityType: "return",
            entityId: id,
            after: { reason },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return { status: "rejected" };
    },
  );

  app.post(
    "/api/v1/admin/returns/:id/receive",
    { preHandler: requirePermission("returns:manage") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const ret = await db.get<{ status: ReturnStatus }>(
        `SELECT status FROM returns WHERE id = ?`,
        id,
      );
      if (!ret) throw Errors.notFound("Return not found");
      if (!canTransitionReturn(ret.status, "received")) {
        throw Errors.invalidState(
          `Cannot mark received from status '${ret.status}'`,
        );
      }
      await db.run(
        `UPDATE returns SET status = 'received', received_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
        id,
      );
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "return.received",
        entityType: "return",
        entityId: id,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { status: "received" };
    },
  );

  app.post(
    "/api/v1/admin/returns/:id/qc",
    { preHandler: requirePermission("returns:manage") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const body = z
        .object({
          results: z
            .array(
              z.object({
                returnItemId: z.string().min(1),
                condition: z.enum(["sellable", "damaged"]),
              }),
            )
            .min(1),
        })
        .strict()
        .parse(req.body);

      return await db.transaction(async (tx) => {
        const ret = await tx.get<{
          id: string;
          order_id: string;
          kind: string;
          status: ReturnStatus;
        }>(`SELECT * FROM returns WHERE id = ?`, id);
        if (!ret) throw Errors.notFound("Return not found");
        if (ret.status !== "received") {
          throw Errors.invalidState(
            "Return must be marked received before QC.",
          );
        }

        let anySellable = false;
        let allSellable = true;
        const exchangeItemsToFulfil: Array<{ variantId: string; qty: number }> =
          [];

        for (const resItem of body.results) {
          const ri = await tx.get<{
            id: string;
            order_item_id: string;
            qty: number;
            exchange_variant_id: string | null;
            variant_id: string;
            unit_cost_paise: number | null;
          }>(
            `SELECT ri.*, oi.variant_id, oi.unit_cost_paise
               FROM return_items ri
               JOIN order_items oi ON oi.id = ri.order_item_id
              WHERE ri.id = ? AND ri.return_id = ?`,
            resItem.returnItemId,
            id,
          );
          if (!ri)
            throw Errors.notFound(
              `Return item ${resItem.returnItemId} not found`,
            );

          const isSellable = resItem.condition === "sellable";
          if (isSellable) anySellable = true;
          else allSellable = false;

          await tx.run(
            `UPDATE return_items SET condition = ?, restock = ? WHERE id = ?`,
            resItem.condition,
            isSellable ? 1 : 0,
            ri.id,
          );

          await tx.run(
            `UPDATE order_items SET returned_qty = returned_qty + ? WHERE id = ?`,
            ri.qty,
            ri.order_item_id,
          );

          if (isSellable) {
            await invService.restockInTx(
              {
                variantId: ri.variant_id,
                qty: ri.qty,
                unitCostPaise: ri.unit_cost_paise,
                movementType: "return_restock",
                refType: "return",
                refId: id,
                reason: "Return QC passed — restocked",
                actorId: req.auth!.userId,
              },
              tx,
            );
            if (ret.kind === "exchange" && ri.exchange_variant_id) {
              exchangeItemsToFulfil.push({
                variantId: ri.exchange_variant_id,
                qty: ri.qty,
              });
            }
          } else {
            // Damaged return: record write-off in inventory_movements for P&L visibility (PRD BR-10)
            await tx.run(
              `INSERT INTO inventory_movements (id, variant_id, type, qty_delta, unit_cost_paise, ref_type, ref_id, reason, actor_id)
               VALUES (?, ?, 'write_off', ?, ?, 'return', ?, 'Return failed QC (damaged)', ?)`,
              newId(),
              ri.variant_id,
              -ri.qty,
              ri.unit_cost_paise,
              id,
              req.auth!.userId,
            );
          }
        }

        const nextStatus: ReturnStatus = anySellable
          ? "qc_passed"
          : "qc_failed";
        let exchangeOrderId: string | null = null;

        if (
          ret.kind === "exchange" &&
          allSellable &&
          exchangeItemsToFulfil.length > 0
        ) {
          const origOrder = (await tx.get<{
            id: string;
            user_id: string | null;
            customer_email: string | null;
            customer_phone: string | null;
            shipping_address: string;
            supply_state_code: string;
          }>(`SELECT * FROM orders WHERE id = ?`, ret.order_id))!;
          const store = await getSettingValue<{ invoicePrefix?: string }>(
            tx,
            "store",
            {},
          );
          exchangeOrderId = newId();
          const exOrderNo = await allocateOrderNumber(
            tx,
            store.invoicePrefix ?? "SW",
          );
          const exInv = await allocateInvoiceNumber(
            tx,
            store.invoicePrefix ?? "SW",
          );

          await tx.run(
            `INSERT INTO orders (
              id, order_no, user_id, parent_order_id, channel, status, payment_method, payment_status,
              subtotal_paise, discount_paise, shipping_paise, cod_fee_paise, total_paise, tax_paise,
              customer_email, customer_phone, shipping_address, supply_state_code,
              invoice_no, invoice_date, notes, confirmed_at
            ) VALUES (?, ?, ?, ?, 'web', 'confirmed', 'online', 'paid', 0, 0, 0, 0, 0, 0, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
            exchangeOrderId,
            exOrderNo,
            origOrder.user_id,
            origOrder.id,
            origOrder.customer_email,
            origOrder.customer_phone,
            origOrder.shipping_address,
            origOrder.supply_state_code,
            exInv.invoiceNo,
            exInv.invoiceDate,
            `Exchange replacement for return ${id}`,
          );

          for (const ex of exchangeItemsToFulfil) {
            const v = (await tx.get<{
              id: string;
              sku: string;
              option_values: string;
              product_name: string;
              tax_rate_bp: number;
              hsn_code: string | null;
            }>(
              `SELECT v.id, v.sku, v.option_values, p.name AS product_name, p.tax_rate_bp, p.hsn_code
                 FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?`,
              ex.variantId,
            ))!;
            await tx.run(
              `INSERT INTO order_items (id, order_id, variant_id, sku, product_name, variant_title, qty, unit_price_paise, discount_paise, line_total_paise, tax_rate_bp, tax_paise, hsn_code)
               VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, 0, ?)`,
              newId(),
              exchangeOrderId,
              v.id,
              v.sku,
              v.product_name,
              v.option_values,
              ex.qty,
              v.tax_rate_bp,
              v.hsn_code,
            );
          }

          await invService.reserveStockInTx(
            exchangeItemsToFulfil,
            "order",
            exchangeOrderId,
            new Date(Date.now() + 60_000).toISOString(),
            tx,
          );
          await invService.commitOrderReservationsInTx(
            exchangeOrderId,
            req.auth!.userId,
            tx,
          );
        }

        await tx.run(
          `UPDATE returns
              SET status = ?,
                  exchange_order_id = ?,
                  qc_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE id = ?`,
          nextStatus,
          exchangeOrderId,
          id,
        );

        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "return.qc_completed",
            entityType: "return",
            entityId: id,
            after: {
              status: nextStatus,
              results: body.results,
              exchangeOrderId,
            },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );

        return { status: nextStatus, exchangeOrderId };
      });
    },
  );

  // Issue refund (requires refunds:approve + step-up auth per TRD §7.2 & §7.4)
  app.post(
    "/api/v1/admin/orders/:id/refunds",
    { preHandler: [requirePermission("refunds:approve"), requireStepUpAuth()] },
    async (req, reply) => {
      const { id: orderId } = z
        .object({ id: z.string().min(1) })
        .parse(req.params);
      const body = z
        .object({
          returnId: z.string().optional().nullable(),
          amountPaise: z.number().int().min(1),
          method: z.enum(["original", "bank_transfer", "upi", "store_credit"]),
        })
        .strict()
        .parse(req.body);

      const order = await db.get<{
        id: string;
        order_no: string;
        total_paise: number;
        tax_paise: number;
        payment_method: string;
        customer_email: string | null;
      }>(`SELECT * FROM orders WHERE id = ?`, orderId);
      if (!order) throw Errors.notFound("Order not found");

      const alreadyRefunded = (await db.get<{ s: number }>(
        `SELECT COALESCE(SUM(amount_paise), 0) AS s FROM refunds WHERE order_id = ? AND status = 'processed'`,
        orderId,
      )) ?? { s: 0 };
      if (alreadyRefunded.s + body.amountPaise > order.total_paise) {
        throw Errors.businessRule("Total refunds cannot exceed order total.");
      }

      let providerRefundId: string | null = null;
      if (body.method === "original" && order.payment_method === "online") {
        const payRow = await db.get<{ provider_payment_id: string | null }>(
          `SELECT provider_payment_id FROM payments WHERE order_id = ? AND status = 'captured' ORDER BY created_at DESC LIMIT 1`,
          orderId,
        );
        if (payRow?.provider_payment_id) {
          const res = await app.ctx.paymentProvider.refundPayment({
            providerPaymentId: payRow.provider_payment_id,
            amountPaise: body.amountPaise,
          });
          providerRefundId = res.providerRefundId;
        }
      }

      const refundId = newId();
      const approxTaxRatioBp =
        order.total_paise > 0
          ? Math.round(
              (order.tax_paise * 10000) /
                Math.max(1, order.total_paise - order.tax_paise),
            )
          : 0;
      const refundTaxPaise = computeTaxInclusiveGst(
        body.amountPaise,
        approxTaxRatioBp,
      );

      await db.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO refunds (id, order_id, return_id, amount_paise, tax_paise, method, status, provider_refund_id, created_by, processed_at)
           VALUES (?, ?, ?, ?, ?, ?, 'processed', ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
          refundId,
          orderId,
          body.returnId ?? null,
          body.amountPaise,
          refundTaxPaise,
          body.method,
          providerRefundId,
          req.auth!.userId,
        );

        const newTotalRefunded = alreadyRefunded.s + body.amountPaise;
        const fullRefund = newTotalRefunded >= order.total_paise;

        await tx.run(
          `UPDATE orders
              SET payment_status = ?,
                  status = CASE
                    WHEN status IN ('delivered','partially_returned') THEN ?
                    ELSE status
                  END,
                  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE id = ?`,
          fullRefund ? "refunded" : "partially_refunded",
          fullRefund ? "returned" : "partially_returned",
          orderId,
        );

        if (body.returnId) {
          await tx.run(
            `UPDATE returns SET status = 'refunded' WHERE id = ?`,
            body.returnId,
          );
        }

        if (order.customer_email) {
          await enqueueOutboxEvent(tx, "refund_processed", {
            orderNo: order.order_no,
            email: order.customer_email,
            amountPaise: body.amountPaise,
          });
        }

        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "refund.processed",
            entityType: "refund",
            entityId: refundId,
            after: {
              orderId,
              amountPaise: body.amountPaise,
              method: body.method,
              providerRefundId,
            },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });

      return reply
        .code(201)
        .send({ id: refundId, providerRefundId, status: "processed" });
    },
  );
}
