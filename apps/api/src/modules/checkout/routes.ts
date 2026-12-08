import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  calculateOrderQuote,
  checkoutCreateOrderSchema,
  checkoutQuoteSchema,
  razorpayVerifySchema,
  type PricableLineInput,
} from "@stylish-world/shared";
import type { SqlExecutor } from "../../db/connection.js";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import { requireAuth } from "../auth/middleware.js";
import { buildShippingSettingsInput } from "../cart/routes.js";
import { validateCouponForBag } from "../coupons/routes.js";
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

interface CartVariantRow {
  variant_id: string;
  qty: number;
  sku: string;
  option_values: string;
  price_paise: number;
  weight_g: number | null;
  variant_active: number;
  product_id: string;
  product_name: string;
  product_status: string;
  category_id: string;
  brand_id: string | null;
  tax_rate_bp: number;
  hsn_code: string | null;
  shipping_class: string;
  image_url: string | null;
}

export async function confirmPrepaidOrderInTx(
  sqlite: SqlExecutor,
  invService: InventoryService,
  params: {
    orderId: string;
    provider: string;
    providerOrderId: string | null;
    providerPaymentId: string;
    method: string | null;
    feePaise: number | null;
    rawPayload: unknown;
  },
): Promise<{ alreadyConfirmed: boolean; orderNo: string }> {
  const order = await sqlite.get<{
    id: string;
    order_no: string;
    status: string;
    total_paise: number;
    customer_email: string | null;
    invoice_no: string | null;
  }>(
    `SELECT id, order_no, status, total_paise, customer_email, invoice_no
       FROM orders
      WHERE id = ?`,
    params.orderId,
  );

  if (!order) throw Errors.notFound("Order not found");

  if (order.status !== "pending_payment") {
    return { alreadyConfirmed: true, orderNo: order.order_no };
  }

  await invService.commitOrderReservationsInTx(order.id, null, sqlite);

  const store = await getSettingValue<{ invoicePrefix?: string }>(
    sqlite,
    "store",
    {},
  );
  const inv = await allocateInvoiceNumber(sqlite, store.invoicePrefix ?? "SW");

  await sqlite.run(
    `UPDATE orders
        SET status = 'confirmed',
            payment_status = 'paid',
            invoice_no = COALESCE(invoice_no, ?),
            invoice_date = COALESCE(invoice_date, ?),
            gateway_fee_paise = COALESCE(?, gateway_fee_paise),
            confirmed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id = ?`,
    inv.invoiceNo,
    inv.invoiceDate,
    params.feePaise,
    order.id,
  );

  await sqlite.run(
    `INSERT INTO payments (id, order_id, provider, provider_order_id, provider_payment_id, amount_paise, method, status, fee_paise, raw, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'captured', ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
     ON CONFLICT(provider_payment_id) DO UPDATE SET
       status = 'captured',
       fee_paise = COALESCE(excluded.fee_paise, payments.fee_paise),
       raw = excluded.raw,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
    newId(),
    order.id,
    params.provider,
    params.providerOrderId,
    params.providerPaymentId,
    order.total_paise,
    params.method,
    params.feePaise,
    JSON.stringify(params.rawPayload),
  );

  if (order.customer_email) {
    await enqueueOutboxEvent(sqlite, "order_confirmed", {
      orderId: order.id,
      orderNo: order.order_no,
      email: order.customer_email,
      totalPaise: order.total_paise,
    });
  }

  await createAdminNotification(sqlite, {
    kind: "new_order",
    title: `New prepaid order ${order.order_no}`,
    body: `Confirmed for ₹${Math.round(order.total_paise / 100)}`,
    link: `/admin/orders/${order.id}`,
  });

  return { alreadyConfirmed: false, orderNo: order.order_no };
}

export async function registerCheckoutRoutes(
  app: FastifyInstance,
): Promise<void> {
  const db = app.ctx.sqlite;
  const invService = new InventoryService(db);

  async function loadUserBagLines(userId: string): Promise<{
    cartId: string | null;
    couponCode: string | null;
    rows: CartVariantRow[];
    pricable: PricableLineInput[];
  }> {
    const cart = await db.get<{ id: string; coupon_code: string | null }>(
      `SELECT id, coupon_code FROM carts WHERE user_id = ?`,
      userId,
    );

    if (!cart) {
      return { cartId: null, couponCode: null, rows: [], pricable: [] };
    }

    const rows = await db.all<CartVariantRow>(
      `SELECT ci.variant_id, ci.qty, v.sku, v.option_values, v.price_paise, v.weight_g, v.is_active AS variant_active,
              p.id AS product_id, p.name AS product_name, p.status AS product_status,
              p.category_id, p.brand_id, p.tax_rate_bp, p.hsn_code, p.shipping_class,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS image_url
         FROM cart_items ci
         JOIN product_variants v ON v.id = ci.variant_id
         JOIN products p ON p.id = v.product_id
        WHERE ci.cart_id = ?`,
      cart.id,
    );

    const pricable: PricableLineInput[] = rows
      .filter((r) => r.product_status === "active" && r.variant_active === 1)
      .map((r) => {
        const opts = JSON.parse(r.option_values) as Record<string, string>;
        const variantTitle = Object.entries(opts)
          .map(([k, val]) => `${k}: ${val}`)
          .join(", ");
        return {
          variantId: r.variant_id,
          productId: r.product_id,
          categoryId: r.category_id,
          brandId: r.brand_id,
          sku: r.sku,
          productName: r.product_name,
          variantTitle: variantTitle || null,
          qty: r.qty,
          unitPricePaise: r.price_paise,
          taxRateBp: r.tax_rate_bp,
          hsnCode: r.hsn_code,
          weightG: r.weight_g,
        };
      });

    return { cartId: cart.id, couponCode: cart.coupon_code, rows, pricable };
  }

  async function validateServiceabilityAndCod(
    pincode: string,
    rows: CartVariantRow[],
    paymentMethod: "online" | "cod",
    totalPaise: number,
  ) {
    const pin = await db.get<{
      pincode: string;
      state_code: string | null;
      city: string | null;
      cod_allowed: number;
      restricted_allowed: number;
      eta_min_days: number | null;
      eta_max_days: number | null;
    }>(
      `SELECT * FROM serviceable_pincodes WHERE pincode = ? AND is_active = 1`,
      pincode,
    );

    if (!pin) {
      throw Errors.businessRule(
        "We can't deliver to this PIN code yet. Try another address, or contact us.",
      );
    }

    const hasRestricted = rows.some((r) => r.shipping_class === "restricted");
    if (hasRestricted && pin.restricted_allowed === 0) {
      throw Errors.businessRule(
        "Your bag contains a fragrance/restricted item that cannot be shipped to this PIN code.",
      );
    }

    const codSettings = await getSettingValue<{
      enabled?: boolean;
      maxOrderPaise?: number;
      verificationRequired?: boolean;
    }>(db, "cod", {});

    let codEligible = true;
    let codIneligibleReason: string | null = null;

    if (codSettings.enabled === false) {
      codEligible = false;
      codIneligibleReason = "Cash on Delivery is currently disabled.";
    } else if (pin.cod_allowed === 0) {
      codEligible = false;
      codIneligibleReason =
        "Cash on Delivery is not available for this PIN code.";
    } else if (totalPaise > (codSettings.maxOrderPaise ?? 1000000)) {
      codEligible = false;
      codIneligibleReason = `Cash on Delivery is available up to ₹${Math.round((codSettings.maxOrderPaise ?? 1000000) / 100)}.`;
    }

    if (paymentMethod === "cod" && !codEligible) {
      throw Errors.businessRule(
        codIneligibleReason ?? "COD is unavailable for this order.",
      );
    }

    return {
      pincode: pin.pincode,
      stateCode: pin.state_code,
      etaMinDays: pin.eta_min_days ?? 3,
      etaMaxDays: pin.eta_max_days ?? 6,
      codEligible,
      codIneligibleReason,
      codVerificationRequired: Boolean(codSettings.verificationRequired),
    };
  }

  app.post(
    "/api/v1/checkout/quote",
    { preHandler: requireAuth() },
    async (req) => {
      const input = checkoutQuoteSchema.parse(req.body);
      const bag = await loadUserBagLines(req.auth!.userId);
      if (bag.pricable.length === 0) {
        throw Errors.businessRule("Your bag is empty.");
      }

      const settings = await buildShippingSettingsInput(app);
      let supplyStateCode = input.supplyStateCode ?? settings.storeStateCode;
      let pincode = input.pincode;

      if (input.addressId) {
        const addr = await db.get<{ state_code: string; pincode: string }>(
          `SELECT * FROM addresses WHERE id = ? AND user_id = ?`,
          input.addressId,
          req.auth!.userId,
        );
        if (!addr) throw Errors.notFound("Address not found");
        supplyStateCode = addr.state_code;
        pincode = addr.pincode;
      }

      const rawSubtotal = bag.pricable.reduce(
        (s, l) => s + l.unitPricePaise * l.qty,
        0,
      );
      const code =
        input.couponCode === undefined ? bag.couponCode : input.couponCode;
      const validCoupon = code
        ? await validateCouponForBag(db, code, req.auth!.userId, rawSubtotal)
        : null;

      const quote = calculateOrderQuote({
        lines: bag.pricable,
        coupon: validCoupon?.coupon ?? null,
        supplyStateCode,
        paymentMethod: input.paymentMethod,
        settings,
      });

      const serviceability = pincode
        ? await validateServiceabilityAndCod(
            pincode,
            bag.rows,
            input.paymentMethod,
            quote.totalPaise,
          )
        : null;

      return { quote, serviceability };
    },
  );

  app.post(
    "/api/v1/checkout/orders",
    {
      preHandler: requireAuth(),
      config: { rateLimit: { max: 20, timeWindow: "1 minute" } },
    },
    async (req, reply) => {
      const idempotencyKey = req.headers["idempotency-key"];
      if (
        typeof idempotencyKey !== "string" ||
        idempotencyKey.trim().length < 8
      ) {
        throw Errors.validation("Idempotency-Key header is required");
      }

      const existingByKey = await db.get<{
        id: string;
        order_no: string;
        status: string;
        payment_method: string;
        total_paise: number;
      }>(`SELECT * FROM orders WHERE idempotency_key = ?`, idempotencyKey);

      if (existingByKey) {
        const paymentRow = await db.get<{ provider_order_id: string | null }>(
          `SELECT provider_order_id FROM payments WHERE order_id = ?`,
          existingByKey.id,
        );
        return {
          orderId: existingByKey.id,
          orderNo: existingByKey.order_no,
          status: existingByKey.status,
          paymentMethod: existingByKey.payment_method,
          totalPaise: existingByKey.total_paise,
          providerOrderId: paymentRow?.provider_order_id ?? null,
          keyId: app.ctx.env.RAZORPAY_KEY_ID || "rzp_test_mock",
        };
      }

      const input = checkoutCreateOrderSchema.parse(req.body);
      const userId = req.auth!.userId;

      const addr = await db.get<{
        id: string;
        full_name: string;
        phone: string;
        line1: string;
        line2: string | null;
        landmark: string | null;
        city: string;
        state_code: string;
        pincode: string;
      }>(
        `SELECT * FROM addresses WHERE id = ? AND user_id = ?`,
        input.addressId,
        userId,
      );
      if (!addr) throw Errors.notFound("Shipping address not found");

      const bag = await loadUserBagLines(userId);
      if (bag.pricable.length === 0) {
        throw Errors.businessRule("Your bag is empty.");
      }

      if (bag.pricable.length !== bag.rows.length) {
        throw Errors.businessRule(
          "Some items in your bag are no longer available. Please review your bag.",
        );
      }

      const settings = await buildShippingSettingsInput(app);
      const rawSubtotal = bag.pricable.reduce(
        (s, l) => s + l.unitPricePaise * l.qty,
        0,
      );
      const code =
        input.couponCode === undefined ? bag.couponCode : input.couponCode;
      const couponMatch = code
        ? await validateCouponForBag(db, code, userId, rawSubtotal)
        : null;

      const quote = calculateOrderQuote({
        lines: bag.pricable,
        coupon: couponMatch?.coupon ?? null,
        supplyStateCode: addr.state_code,
        paymentMethod: input.paymentMethod,
        settings,
      });

      const serviceability = await validateServiceabilityAndCod(
        addr.pincode,
        bag.rows,
        input.paymentMethod,
        quote.totalPaise,
      );

      const store = await getSettingValue<{ invoicePrefix?: string }>(
        db,
        "store",
        {},
      );
      const checkoutCfg = await getSettingValue<{
        reservationTtlMinutes?: number;
      }>(db, "checkout", {});
      const ttlMinutes =
        checkoutCfg.reservationTtlMinutes ??
        app.ctx.env.RESERVATION_TTL_MINUTES;
      const expiresAtIso = new Date(
        Date.now() + ttlMinutes * 60 * 1000,
      ).toISOString();

      const orderId = newId();
      const isCod = input.paymentMethod === "cod";
      const initialStatus = isCod
        ? serviceability.codVerificationRequired
          ? "awaiting_verification"
          : "confirmed"
        : "pending_payment";

      let orderNo = "";
      await db.transaction(async (tx) => {
        orderNo = await allocateOrderNumber(tx, store.invoicePrefix ?? "SW");

        const invData =
          initialStatus === "confirmed"
            ? await allocateInvoiceNumber(tx, store.invoicePrefix ?? "SW")
            : null;

        await tx.run(
          `INSERT INTO orders (
            id, order_no, user_id, channel, status, payment_method, payment_status,
            subtotal_paise, discount_paise, shipping_paise, shipping_tax_paise,
            cod_fee_paise, cod_fee_tax_paise, total_paise, tax_paise,
            cgst_paise, sgst_paise, igst_paise, coupon_code,
            customer_email, customer_phone, shipping_address, supply_state_code,
            invoice_no, invoice_date, notes, idempotency_key, confirmed_at
          ) VALUES (?, ?, ?, 'web', ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          orderId,
          orderNo,
          userId,
          initialStatus,
          input.paymentMethod,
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
          quote.couponApplied,
          req.auth!.email,
          addr.phone,
          JSON.stringify({
            fullName: addr.full_name,
            phone: addr.phone,
            line1: addr.line1,
            line2: addr.line2,
            landmark: addr.landmark,
            city: addr.city,
            stateCode: addr.state_code,
            pincode: addr.pincode,
          }),
          addr.state_code,
          invData?.invoiceNo ?? null,
          invData?.invoiceDate ?? null,
          input.notes ?? null,
          idempotencyKey,
          initialStatus === "confirmed" ? new Date().toISOString() : null,
        );

        for (let idx = 0; idx < quote.lines.length; idx++) {
          const ql = quote.lines[idx]!;
          const meta = bag.pricable[idx]!;
          const rawRow = bag.rows.find((r) => r.variant_id === ql.variantId);
          await tx.run(
            `INSERT INTO order_items (
              id, order_id, variant_id, sku, product_name, variant_title, image_url,
              qty, unit_price_paise, discount_paise, line_total_paise, tax_rate_bp, tax_paise, hsn_code, unit_cost_paise
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
            newId(),
            orderId,
            ql.variantId,
            meta.sku,
            meta.productName,
            meta.variantTitle,
            rawRow?.image_url ?? null,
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
          expiresAtIso,
          tx,
        );

        if (couponMatch) {
          await tx.run(
            `INSERT INTO coupon_redemptions (id, coupon_id, user_id, order_id, discount_paise, status)
             VALUES (?, ?, ?, ?, ?, 'active')`,
            newId(),
            couponMatch.couponId,
            userId,
            orderId,
            quote.discountPaise,
          );
        }

        if (initialStatus === "confirmed") {
          await invService.commitOrderReservationsInTx(orderId, userId, tx);
          await enqueueOutboxEvent(tx, "order_confirmed", {
            orderId,
            orderNo,
            email: req.auth!.email,
            totalPaise: quote.totalPaise,
          });
          await createAdminNotification(tx, {
            kind: "new_order",
            title: `New COD order ${orderNo}`,
            body: `Collect ₹${Math.round(quote.totalPaise / 100)} on delivery`,
            link: `/admin/orders/${orderId}`,
          });
        } else if (initialStatus === "awaiting_verification") {
          await enqueueOutboxEvent(tx, "cod_awaiting_verification", {
            orderId,
            orderNo,
            email: req.auth!.email,
            totalPaise: quote.totalPaise,
          });
          await createAdminNotification(tx, {
            kind: "cod_verify",
            title: `Verify COD order ${orderNo}`,
            body: `Awaiting confirmation for ₹${Math.round(quote.totalPaise / 100)}`,
            link: `/admin/orders/${orderId}`,
          });
        }

        if (bag.cartId) {
          await tx.run(`DELETE FROM cart_items WHERE cart_id = ?`, bag.cartId);
          await tx.run(
            `UPDATE carts SET coupon_code = NULL WHERE id = ?`,
            bag.cartId,
          );
        }
      });

      if (isCod) {
        return reply.code(201).send({
          orderId,
          orderNo,
          status: initialStatus,
          paymentMethod: "cod",
          totalPaise: quote.totalPaise,
          providerOrderId: null,
          keyId: null,
        });
      }

      const gwOrder = await app.ctx.paymentProvider.createOrder({
        amountPaise: quote.totalPaise,
        receipt: orderNo,
      });

      await db.run(
        `INSERT INTO payments (id, order_id, provider, provider_order_id, amount_paise, status)
         VALUES (?, ?, ?, ?, ?, 'created')`,
        newId(),
        orderId,
        gwOrder.provider,
        gwOrder.providerOrderId,
        gwOrder.amountPaise,
      );

      return reply.code(201).send({
        orderId,
        orderNo,
        status: initialStatus,
        paymentMethod: "online",
        totalPaise: quote.totalPaise,
        providerOrderId: gwOrder.providerOrderId,
        keyId: gwOrder.keyId,
      });
    },
  );

  app.post(
    "/api/v1/payments/razorpay/verify",
    { preHandler: requireAuth() },
    async (req) => {
      const input = razorpayVerifySchema.parse(req.body);
      const order = await db.get<{
        id: string;
        user_id: string;
        order_no: string;
      }>(
        `SELECT id, user_id, order_no FROM orders WHERE id = ? AND user_id = ?`,
        input.orderId,
        req.auth!.userId,
      );
      if (!order) throw Errors.notFound("Order not found");

      const valid = app.ctx.paymentProvider.verifyClientSignature({
        providerOrderId: input.razorpayOrderId,
        providerPaymentId: input.razorpayPaymentId,
        signature: input.razorpaySignature,
      });
      if (!valid) {
        throw Errors.forbidden("Payment signature verification failed");
      }

      const res = await db.transaction(async (tx) =>
        confirmPrepaidOrderInTx(tx, invService, {
          orderId: order.id,
          provider: "razorpay",
          providerOrderId: input.razorpayOrderId,
          providerPaymentId: input.razorpayPaymentId,
          method: "online",
          feePaise: null,
          rawPayload: input,
        }),
      );
      return { confirmed: true, ...res };
    },
  );

  app.register(async (webhookScope) => {
    webhookScope.addContentTypeParser(
      "application/json",
      { parseAs: "buffer" },
      (_req, body, done) => {
        done(null, body);
      },
    );

    webhookScope.post("/api/v1/webhooks/razorpay", async (req, reply) => {
      const rawBuf = req.body as Buffer;
      const sig = req.headers["x-razorpay-signature"];
      if (
        typeof sig !== "string" ||
        !app.ctx.paymentProvider.verifyWebhookSignature(rawBuf, sig)
      ) {
        throw Errors.forbidden("Invalid webhook signature");
      }

      const rawStr = rawBuf.toString("utf8");
      const payload = JSON.parse(rawStr) as {
        event?: string;
        payload?: {
          payment?: {
            entity?: {
              id?: string;
              order_id?: string;
              method?: string;
              fee?: number;
              notes?: { order_no?: string };
            };
          };
          order?: { entity?: { id?: string; receipt?: string } };
        };
      };

      const headerEventId = req.headers["x-razorpay-event-id"];
      const eventType = payload.event ?? "unknown";
      const payEntity = payload.payload?.payment?.entity;
      const eventId =
        typeof headerEventId === "string"
          ? headerEventId
          : `${eventType}:${payEntity?.id ?? payload.payload?.order?.entity?.id ?? newId()}`;

      const result = await db.transaction(async (tx) => {
        try {
          await tx.run(
            `INSERT INTO webhook_events (id, provider, event_id, type, payload, status)
             VALUES (?, 'razorpay', ?, ?, ?, 'received')`,
            newId(),
            eventId,
            eventType,
            rawStr,
          );
        } catch (err: unknown) {
          if (err instanceof Error && err.message.includes("UNIQUE")) {
            return { deduplicated: true };
          }
          throw err;
        }

        if (
          (eventType === "payment.captured" || eventType === "order.paid") &&
          payEntity?.id
        ) {
          const payRow = payEntity.order_id
            ? await tx.get<{ order_id: string }>(
                `SELECT order_id FROM payments WHERE provider_order_id = ?`,
                payEntity.order_id,
              )
            : undefined;

          const receiptOrder = payload.payload?.order?.entity?.receipt
            ? await tx.get<{ id: string }>(
                `SELECT id FROM orders WHERE order_no = ?`,
                payload.payload.order.entity.receipt,
              )
            : undefined;

          const targetOrderId = payRow?.order_id ?? receiptOrder?.id;
          if (targetOrderId) {
            await confirmPrepaidOrderInTx(tx, invService, {
              orderId: targetOrderId,
              provider: "razorpay",
              providerOrderId: payEntity.order_id ?? null,
              providerPaymentId: payEntity.id,
              method: payEntity.method ?? null,
              feePaise:
                typeof payEntity.fee === "number" ? payEntity.fee : null,
              rawPayload: payload,
            });
          }
        }

        await tx.run(
          `UPDATE webhook_events SET status = 'processed', processed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE provider = 'razorpay' AND event_id = ?`,
          eventId,
        );
        return { deduplicated: false };
      });

      return reply.code(200).send({ ok: true, ...result });
    });
  });
}
