import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  calculateOrderQuote,
  cartItemPatchSchema,
  cartItemUpsertSchema,
  type PricableLineInput,
  type ShippingSettingsInput,
} from "@stylish-world/shared";
import { Errors } from "../../lib/errors.js";
import { generateOpaqueToken, newId, sha256Hex } from "../../lib/ids.js";
import { ANON_BAG_COOKIE_NAME } from "../auth/middleware.js";
import { validateCouponForBag } from "../coupons/routes.js";
import { getSettingValue } from "../settings/routes.js";

export async function buildShippingSettingsInput(
  app: FastifyInstance,
): Promise<ShippingSettingsInput> {
  const db = app.ctx.sqlite;
  const shipping = await getSettingValue<{
    flatRatePaise?: number;
    freeAbovePaise?: number | null;
    shippingTaxRateBp?: number;
  }>(db, "shipping", {});
  const cod = await getSettingValue<{
    enabled?: boolean;
    feePaise?: number;
    feeTaxRateBp?: number;
    maxOrderPaise?: number;
  }>(db, "cod", {});
  const store = await getSettingValue<{ stateCode?: string }>(db, "store", {});

  return {
    flatRatePaise: shipping.flatRatePaise ?? 9900,
    freeAbovePaise:
      shipping.freeAbovePaise === undefined ? 199900 : shipping.freeAbovePaise,
    codEnabled: cod.enabled ?? true,
    codFeePaise: cod.feePaise ?? 4900,
    codMaxOrderPaise: cod.maxOrderPaise ?? 1000000,
    shippingTaxRateBp: shipping.shippingTaxRateBp ?? 1800,
    codFeeTaxRateBp: cod.feeTaxRateBp ?? 1800,
    storeStateCode: store.stateCode ?? app.ctx.env.STORE_STATE_CODE,
  };
}

export async function resolveOrCreateCart(
  app: FastifyInstance,
  req: FastifyRequest,
  reply: FastifyReply,
  createIfMissing: boolean,
): Promise<{ id: string; coupon_code: string | null } | null> {
  const db = app.ctx.sqlite;
  if (req.auth) {
    let cart = await db.get<{ id: string; coupon_code: string | null }>(
      `SELECT id, coupon_code FROM carts WHERE user_id = ?`,
      req.auth.userId,
    );
    if (!cart && createIfMissing) {
      const id = newId();
      await db.run(
        `INSERT INTO carts (id, user_id) VALUES (?, ?)`,
        id,
        req.auth.userId,
      );
      cart = { id, coupon_code: null };
    }
    return cart ?? null;
  }

  const rawBagToken = req.cookies?.[ANON_BAG_COOKIE_NAME];
  if (rawBagToken) {
    const hash = sha256Hex(rawBagToken);
    const existing = await db.get<{ id: string; coupon_code: string | null }>(
      `SELECT id, coupon_code FROM carts WHERE anon_token_hash = ?`,
      hash,
    );
    if (existing) return existing;
  }

  if (!createIfMissing) return null;

  const newToken = generateOpaqueToken(24);
  const id = newId();
  await db.run(
    `INSERT INTO carts (id, anon_token_hash) VALUES (?, ?)`,
    id,
    sha256Hex(newToken),
  );
  reply.setCookie(ANON_BAG_COOKIE_NAME, newToken, {
    httpOnly: true,
    secure: app.ctx.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
  return { id, coupon_code: null };
}

export async function loadCartSnapshot(
  app: FastifyInstance,
  cartId: string | null,
  couponCode: string | null,
  userId: string | null,
) {
  const db = app.ctx.sqlite;
  const settings = await buildShippingSettingsInput(app);

  if (!cartId) {
    return {
      items: [],
      couponCode: null,
      couponError: null,
      summary: calculateOrderQuote({
        lines: [],
        coupon: null,
        supplyStateCode: settings.storeStateCode,
        paymentMethod: "online",
        settings,
      }),
      freeShippingThresholdPaise: settings.freeAbovePaise,
    };
  }

  const rows = await db.all<{
    cart_item_id: string;
    qty: number;
    variant_id: string;
    sku: string;
    option_values: string;
    mrp_paise: number;
    price_paise: number;
    weight_g: number | null;
    variant_active: number;
    product_id: string;
    product_name: string;
    product_slug: string;
    product_status: string;
    category_id: string;
    brand_id: string | null;
    tax_rate_bp: number;
    hsn_code: string | null;
    shipping_class: string;
    available: number;
    image_url: string | null;
  }>(
    `SELECT ci.id AS cart_item_id, ci.qty, ci.variant_id,
            v.sku, v.option_values, v.mrp_paise, v.price_paise, v.weight_g, v.is_active AS variant_active,
            p.id AS product_id, p.name AS product_name, p.slug AS product_slug, p.status AS product_status,
            p.category_id, p.brand_id, p.tax_rate_bp, p.hsn_code, p.shipping_class,
            COALESCE(il.on_hand - il.reserved, 0) AS available,
            (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS image_url
       FROM cart_items ci
       JOIN product_variants v ON v.id = ci.variant_id
       JOIN products p ON p.id = v.product_id
       LEFT JOIN inventory_levels il ON il.variant_id = v.id
      WHERE ci.cart_id = ?`,
    cartId,
  );

  const items = rows.map((r) => {
    const opts = JSON.parse(r.option_values) as Record<string, string>;
    const variantTitle = Object.entries(opts)
      .map(([k, val]) => `${k}: ${val}`)
      .join(", ");
    const isUnavailable =
      r.product_status !== "active" ||
      r.variant_active !== 1 ||
      r.available <= 0;
    const clampedQty = isUnavailable ? 0 : Math.min(r.qty, r.available);

    return {
      id: r.cart_item_id,
      variantId: r.variant_id,
      productId: r.product_id,
      productName: r.product_name,
      productSlug: r.product_slug,
      variantTitle,
      sku: r.sku,
      imageUrl: r.image_url,
      qty: r.qty,
      available: Math.max(0, r.available),
      isUnavailable,
      exceedsStock: !isUnavailable && r.qty > r.available,
      unitPricePaise: r.price_paise,
      mrpPaise: r.mrp_paise,
      lineTotalPaise: r.price_paise * clampedQty,
      shippingClass: r.shipping_class,
      _pricable:
        clampedQty > 0
          ? ({
              variantId: r.variant_id,
              productId: r.product_id,
              categoryId: r.category_id,
              brandId: r.brand_id,
              sku: r.sku,
              productName: r.product_name,
              variantTitle: variantTitle || null,
              qty: clampedQty,
              unitPricePaise: r.price_paise,
              taxRateBp: r.tax_rate_bp,
              hsnCode: r.hsn_code,
              weightG: r.weight_g,
            } satisfies PricableLineInput)
          : (null as PricableLineInput | null),
    };
  });

  const pricableLines = items
    .map((i) => i._pricable)
    .filter((x): x is PricableLineInput => x !== null);
  const rawSubtotal = pricableLines.reduce(
    (s, l) => s + l.unitPricePaise * l.qty,
    0,
  );

  let validCoupon = null;
  let couponError: string | null = null;
  if (couponCode && pricableLines.length > 0) {
    try {
      validCoupon = (
        await validateCouponForBag(db, couponCode, userId, rawSubtotal)
      ).coupon;
    } catch (err) {
      couponError =
        err instanceof Error ? err.message : "Coupon cannot be applied";
    }
  }

  const summary = calculateOrderQuote({
    lines: pricableLines,
    coupon: validCoupon,
    supplyStateCode: settings.storeStateCode,
    paymentMethod: "online",
    settings,
  });

  return {
    items: items.map(({ _pricable, ...publicItem }) => publicItem),
    couponCode: validCoupon ? validCoupon.code : couponCode,
    couponError,
    summary,
    freeShippingThresholdPaise: settings.freeAbovePaise,
  };
}

export async function registerCartRoutes(app: FastifyInstance): Promise<void> {
  const db = app.ctx.sqlite;

  app.get("/api/v1/cart", async (req, reply) => {
    const cart = await resolveOrCreateCart(app, req, reply, false);
    return loadCartSnapshot(
      app,
      cart?.id ?? null,
      cart?.coupon_code ?? null,
      req.auth?.userId ?? null,
    );
  });

  app.post("/api/v1/cart/items", async (req, reply) => {
    const input = cartItemUpsertSchema.parse(req.body);
    const variant = await db.get<{
      id: string;
      is_active: number;
      status: string;
      available: number;
    }>(
      `SELECT v.id, v.is_active, p.status, COALESCE(il.on_hand - il.reserved, 0) AS available
         FROM product_variants v
         JOIN products p ON p.id = v.product_id
         LEFT JOIN inventory_levels il ON il.variant_id = v.id
        WHERE v.id = ?`,
      input.variantId,
    );

    if (!variant || variant.status !== "active" || variant.is_active !== 1) {
      throw Errors.notFound("Product variant is unavailable");
    }

    const cart = (await resolveOrCreateCart(app, req, reply, true))!;
    const existing = await db.get<{ id: string; qty: number }>(
      `SELECT id, qty FROM cart_items WHERE cart_id = ? AND variant_id = ?`,
      cart.id,
      input.variantId,
    );

    const desiredQty = Math.min(20, (existing?.qty ?? 0) + input.qty);
    if (variant.available < desiredQty) {
      throw Errors.outOfStock(
        input.variantId,
        variant.available <= 0
          ? "Sold out in this option"
          : `Only ${variant.available} available`,
      );
    }

    if (existing) {
      await db.run(
        `UPDATE cart_items SET qty = ? WHERE id = ?`,
        desiredQty,
        existing.id,
      );
    } else {
      await db.run(
        `INSERT INTO cart_items (id, cart_id, variant_id, qty) VALUES (?, ?, ?, ?)`,
        newId(),
        cart.id,
        input.variantId,
        desiredQty,
      );
    }
    await db.run(
      `UPDATE carts SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
      cart.id,
    );

    return loadCartSnapshot(
      app,
      cart.id,
      cart.coupon_code,
      req.auth?.userId ?? null,
    );
  });

  app.patch("/api/v1/cart/items/:id", async (req, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { qty } = cartItemPatchSchema.parse(req.body);
    const cart = await resolveOrCreateCart(app, req, reply, false);
    if (!cart) throw Errors.notFound("Bag not found");

    const item = await db.get<{ id: string; variant_id: string }>(
      `SELECT id, variant_id FROM cart_items WHERE id = ? AND cart_id = ?`,
      id,
      cart.id,
    );
    if (!item) throw Errors.notFound("Item not in bag");

    if (qty === 0) {
      await db.run(`DELETE FROM cart_items WHERE id = ?`, id);
    } else {
      const lvl = await db.get<{ available: number }>(
        `SELECT on_hand - reserved AS available FROM inventory_levels WHERE variant_id = ?`,
        item.variant_id,
      );
      const available = lvl?.available ?? 0;
      if (qty > available) {
        throw Errors.outOfStock(
          item.variant_id,
          `Only ${Math.max(0, available)} available`,
        );
      }
      await db.run(`UPDATE cart_items SET qty = ? WHERE id = ?`, qty, id);
    }

    return loadCartSnapshot(
      app,
      cart.id,
      cart.coupon_code,
      req.auth?.userId ?? null,
    );
  });

  app.delete("/api/v1/cart/items/:id", async (req, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const cart = await resolveOrCreateCart(app, req, reply, false);
    if (!cart) throw Errors.notFound("Bag not found");
    await db.run(
      `DELETE FROM cart_items WHERE id = ? AND cart_id = ?`,
      id,
      cart.id,
    );
    return loadCartSnapshot(
      app,
      cart.id,
      cart.coupon_code,
      req.auth?.userId ?? null,
    );
  });

  app.post(
    "/api/v1/cart/coupon",
    {
      config: {
        rateLimit: { max: 15, timeWindow: "1 minute" },
      },
    },
    async (req, reply) => {
      const { code } = z
        .object({ code: z.string().trim().min(1).max(40) })
        .parse(req.body);
      const cart = await resolveOrCreateCart(app, req, reply, false);
      if (!cart)
        throw Errors.businessRule(
          "Add items to your bag before applying a code.",
        );

      const snapshot = await loadCartSnapshot(
        app,
        cart.id,
        null,
        req.auth?.userId ?? null,
      );
      if (snapshot.items.length === 0) {
        throw Errors.businessRule(
          "Add items to your bag before applying a code.",
        );
      }

      const validated = await validateCouponForBag(
        db,
        code,
        req.auth?.userId ?? null,
        snapshot.summary.subtotalPaise,
      );
      await db.run(
        `UPDATE carts SET coupon_code = ? WHERE id = ?`,
        validated.coupon.code,
        cart.id,
      );

      return loadCartSnapshot(
        app,
        cart.id,
        validated.coupon.code,
        req.auth?.userId ?? null,
      );
    },
  );

  app.delete("/api/v1/cart/coupon", async (req, reply) => {
    const cart = await resolveOrCreateCart(app, req, reply, false);
    if (!cart) return loadCartSnapshot(app, null, null, null);
    await db.run(`UPDATE carts SET coupon_code = NULL WHERE id = ?`, cart.id);
    return loadCartSnapshot(app, cart.id, null, req.auth?.userId ?? null);
  });
}
