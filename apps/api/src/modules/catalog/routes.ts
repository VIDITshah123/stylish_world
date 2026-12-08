import type { FastifyInstance } from "fastify";
import { parse as parseCsv } from "csv-parse/sync";
import { stringify as stringifyCsv } from "csv-stringify/sync";
import { z } from "zod";
import {
  categoryInputSchema,
  hasPermission,
  pincodeSchema,
  productCreateSchema,
  variantInputSchema,
} from "@stylish-world/shared";
import {
  rebuildSearchIndex,
  searchProductIdsFts,
  syncProductToSearchIndex,
} from "../../db/sqlite-specific/index.js";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import { sanitizeRichText } from "../../lib/sanitize.js";
import { requirePermission } from "../auth/middleware.js";

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function registerCatalogRoutes(
  app: FastifyInstance,
): Promise<void> {
  const db = app.ctx.sqlite;

  // ===== Public Storefront Catalogue =====
  app.get("/api/v1/catalog/categories", async () => {
    const items = await db.all(
      `SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC`,
    );
    return { items };
  });

  app.get("/api/v1/catalog/brands", async () => {
    const items = await db.all(`SELECT * FROM brands ORDER BY name ASC`);
    return { items };
  });

  app.get("/api/v1/catalog/size-charts/:slug", async (req) => {
    const { slug } = z.object({ slug: z.string().min(1) }).parse(req.params);
    const chart = await db.get<Record<string, unknown>>(
      `SELECT * FROM size_charts WHERE slug = ?`,
      slug,
    );
    if (!chart) throw Errors.notFound("Size guide not found");
    return {
      chart: {
        ...chart,
        headers: parseJsonSafe<string[]>(chart.headers_json as string, []),
        rows: parseJsonSafe<string[][]>(chart.rows_json as string, []),
      },
    };
  });

  app.get("/api/v1/catalog/serviceability/:pincode", async (req) => {
    const { pincode } = z.object({ pincode: pincodeSchema }).parse(req.params);
    const row = await db.get<{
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

    if (!row) {
      return {
        serviceable: false,
        pincode,
        codAllowed: false,
        restrictedAllowed: false,
        city: null,
        stateCode: null,
        etaMinDays: null,
        etaMaxDays: null,
      };
    }

    return {
      serviceable: true,
      pincode: row.pincode,
      city: row.city,
      stateCode: row.state_code,
      codAllowed: row.cod_allowed === 1,
      restrictedAllowed: row.restricted_allowed === 1,
      etaMinDays: row.eta_min_days ?? 3,
      etaMaxDays: row.eta_max_days ?? 6,
    };
  });

  app.get("/api/v1/redirects/resolve", async (req) => {
    const { path } = z.object({ path: z.string().min(1) }).parse(req.query);
    const row = await db.get<{ to_path: string; status_code: number }>(
      `SELECT to_path, status_code FROM redirects WHERE from_path = ?`,
      path,
    );
    return { redirect: row ?? null };
  });

  app.get("/api/v1/catalog/products", async (req) => {
    const q = z
      .object({
        category: z.string().optional(),
        brand: z.string().optional(),
        size: z.string().optional(),
        colour: z.string().optional(),
        minPrice: z.coerce.number().int().min(0).optional(),
        maxPrice: z.coerce.number().int().min(0).optional(),
        inStock: z.coerce.boolean().optional(),
        tag: z.string().optional(),
        q: z.string().optional(),
        sort: z
          .enum(["newest", "price_asc", "price_desc", "popularity"])
          .default("newest"),
        limit: z.coerce.number().int().min(1).max(60).default(24),
        offset: z.coerce.number().int().min(0).default(0),
      })
      .parse(req.query);

    const ftsIds = q.q ? await searchProductIdsFts(db, q.q, 100) : null;
    if (ftsIds && ftsIds.length === 0) {
      return {
        items: [],
        total: 0,
        facets: { sizes: [], colours: [], brands: [] },
      };
    }

    const shippingSettingRow = await db.get<{ value: string }>(
      `SELECT value FROM settings WHERE key = 'shipping'`,
    );
    const hideOutOfStock = shippingSettingRow
      ? Boolean(
          parseJsonSafe<{ hideOutOfStock?: boolean }>(
            shippingSettingRow.value,
            {},
          ).hideOutOfStock,
        )
      : false;

    const baseRows = await db.all<{
      id: string;
      name: string;
      slug: string;
      short_description: string | null;
      tags: string;
      shipping_class: string;
      created_at: string;
      category_slug: string;
      category_name: string;
      family: string;
      brand_slug: string | null;
      brand_name: string | null;
      sold_qty: number;
    }>(
      `SELECT p.id, p.name, p.slug, p.short_description, p.tags, p.shipping_class, p.created_at,
              c.slug AS category_slug, c.name AS category_name, c.family,
              b.slug AS brand_slug, b.name AS brand_name,
              COALESCE((SELECT SUM(oi.qty) FROM order_items oi JOIN product_variants pv2 ON pv2.id = oi.variant_id WHERE pv2.product_id = p.id), 0) AS sold_qty
         FROM products p
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN brands b ON b.id = p.brand_id
        WHERE p.status = 'active'`,
    );

    const allVariants = await db.all<{
      id: string;
      product_id: string;
      sku: string;
      option_values: string;
      mrp_paise: number;
      price_paise: number;
      low_stock_threshold: number;
      available: number;
    }>(
      `SELECT v.id, v.product_id, v.sku, v.option_values, v.mrp_paise, v.price_paise, v.low_stock_threshold,
              COALESCE(il.on_hand - il.reserved, 0) AS available
         FROM product_variants v
         LEFT JOIN inventory_levels il ON il.variant_id = v.id
        WHERE v.is_active = 1`,
    );

    const allImages = await db.all<{
      id: string;
      product_id: string;
      url: string;
      alt: string | null;
    }>(
      `SELECT id, product_id, url, alt, sort_order FROM product_images ORDER BY sort_order ASC`,
    );

    const variantsByProduct = new Map<string, typeof allVariants>();
    for (const v of allVariants) {
      const list = variantsByProduct.get(v.product_id) ?? [];
      list.push(v);
      variantsByProduct.set(v.product_id, list);
    }

    const imagesByProduct = new Map<string, typeof allImages>();
    for (const img of allImages) {
      const list = imagesByProduct.get(img.product_id) ?? [];
      list.push(img);
      imagesByProduct.set(img.product_id, list);
    }

    const sizeSet = new Set<string>();
    const colourSet = new Set<string>();
    const brandMap = new Map<string, string>();

    const enriched = baseRows
      .filter((p) => !ftsIds || ftsIds.includes(p.id))
      .map((p) => {
        const pVariants = variantsByProduct.get(p.id) ?? [];
        const pImages = imagesByProduct.get(p.id) ?? [];
        const tags = parseJsonSafe<string[]>(p.tags, []);

        const parsedVariants = pVariants.map((v) => {
          const opts = parseJsonSafe<Record<string, string>>(
            v.option_values,
            {},
          );
          if (opts.Size) sizeSet.add(opts.Size);
          if (opts.Colour) colourSet.add(opts.Colour);
          return { ...v, options: opts };
        });

        if (p.brand_slug && p.brand_name) {
          brandMap.set(p.brand_slug, p.brand_name);
        }

        const totalAvailable = parsedVariants.reduce(
          (sum, v) => sum + Math.max(0, v.available),
          0,
        );
        const minPricePaise =
          parsedVariants.length > 0
            ? Math.min(...parsedVariants.map((v) => v.price_paise))
            : 0;
        const maxMrpPaise =
          parsedVariants.length > 0
            ? Math.max(...parsedVariants.map((v) => v.mrp_paise))
            : 0;
        const matchingMinVariant =
          parsedVariants.find((v) => v.price_paise === minPricePaise) ??
          parsedVariants[0];

        const colours = Array.from(
          new Set(
            parsedVariants
              .map((v) => v.options.Colour)
              .filter(Boolean) as string[],
          ),
        );
        const isLowStock =
          totalAvailable > 0 &&
          parsedVariants.some(
            (v) => v.available > 0 && v.available <= v.low_stock_threshold,
          );

        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          shortDescription: p.short_description,
          categorySlug: p.category_slug,
          categoryName: p.category_name,
          family: p.family,
          brandSlug: p.brand_slug,
          brandName: p.brand_name,
          tags,
          shippingClass: p.shipping_class,
          createdAt: p.created_at,
          soldQty: p.sold_qty,
          pricePaise: minPricePaise,
          mrpPaise: matchingMinVariant?.mrp_paise ?? maxMrpPaise,
          totalAvailable,
          isLowStock,
          colours,
          images: pImages.slice(0, 2),
          variants: parsedVariants,
        };
      });

    const filtered = enriched.filter((p) => {
      if (hideOutOfStock && p.totalAvailable <= 0) return false;
      if (q.category && p.categorySlug !== q.category) return false;
      if (q.brand && p.brandSlug !== q.brand) return false;
      if (q.tag && !p.tags.includes(q.tag)) return false;
      if (q.inStock && p.totalAvailable <= 0) return false;
      if (q.minPrice !== undefined && p.pricePaise < q.minPrice) return false;
      if (q.maxPrice !== undefined && p.pricePaise > q.maxPrice) return false;
      if (
        q.size &&
        !p.variants.some((v) => v.options.Size === q.size && v.available > 0)
      ) {
        return false;
      }
      if (q.colour && !p.colours.includes(q.colour)) return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (ftsIds) {
        return ftsIds.indexOf(a.id) - ftsIds.indexOf(b.id);
      }
      if (q.sort === "price_asc") return a.pricePaise - b.pricePaise;
      if (q.sort === "price_desc") return b.pricePaise - a.pricePaise;
      if (q.sort === "popularity") return b.soldQty - a.soldQty;
      return b.createdAt.localeCompare(a.createdAt);
    });

    const paged = filtered
      .slice(q.offset, q.offset + q.limit)
      .map(({ variants, ...card }) => ({
        ...card,
        quickSizes: variants
          .filter((v) => v.options.Size)
          .map((v) => ({
            variantId: v.id,
            size: v.options.Size!,
            available: v.available,
          })),
      }));

    return {
      items: paged,
      total: filtered.length,
      facets: {
        sizes: Array.from(sizeSet),
        colours: Array.from(colourSet),
        brands: Array.from(brandMap.entries()).map(([slug, name]) => ({
          slug,
          name,
        })),
      },
    };
  });

  app.get("/api/v1/catalog/products/:slug", async (req) => {
    const { slug } = z.object({ slug: z.string().min(1) }).parse(req.params);
    const product = await db.get<Record<string, unknown>>(
      `SELECT p.*, c.slug AS category_slug, c.name AS category_name, c.family,
              b.slug AS brand_slug, b.name AS brand_name
         FROM products p
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN brands b ON b.id = p.brand_id
        WHERE p.slug = ? AND p.status = 'active'`,
      slug,
    );

    if (!product) throw Errors.notFound("Product not found");

    const variants = (
      await db.all<Record<string, unknown>>(
        `SELECT v.id, v.sku, v.option_values, v.mrp_paise, v.price_paise, v.weight_g, v.low_stock_threshold, v.image_id,
                COALESCE(il.on_hand - il.reserved, 0) AS available
           FROM product_variants v
           LEFT JOIN inventory_levels il ON il.variant_id = v.id
          WHERE v.product_id = ? AND v.is_active = 1
          ORDER BY v.price_paise ASC`,
        product.id,
      )
    ).map((v) => ({
      ...v,
      optionValues: parseJsonSafe<Record<string, string>>(
        v.option_values as string,
        {},
      ),
    }));

    const images = await db.all(
      `SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC`,
      product.id,
    );

    const sizeChart = product.size_chart_id
      ? await db.get<Record<string, unknown>>(
          `SELECT * FROM size_charts WHERE id = ?`,
          product.size_chart_id,
        )
      : undefined;

    const related = await db.all(
      `SELECT p.id, p.name, p.slug,
              (SELECT MIN(price_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS price_paise,
              (SELECT MIN(mrp_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS mrp_paise,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS image_url
         FROM products p
        WHERE p.category_id = ? AND p.id <> ? AND p.status = 'active'
        LIMIT 4`,
      product.category_id,
      product.id,
    );

    const reviewRows = await db.all<{ rating: number }>(
      `SELECT r.id, r.rating, r.title, r.body, r.created_at, u.name AS author_name
         FROM reviews r
         JOIN users u ON u.id = r.user_id
        WHERE r.product_id = ? AND r.status = 'published'
        ORDER BY r.created_at DESC
        LIMIT 20`,
      product.id,
    );

    const avgRating =
      reviewRows.length > 0
        ? Math.round(
            (reviewRows.reduce((s, r) => s + r.rating, 0) / reviewRows.length) *
              10,
          ) / 10
        : null;

    return {
      product: {
        id: product.id,
        name: product.name,
        slug: product.slug,
        shortDescription: product.short_description,
        description: product.description,
        categoryId: product.category_id,
        categorySlug: product.category_slug,
        categoryName: product.category_name,
        family: product.family,
        brandSlug: product.brand_slug,
        brandName: product.brand_name,
        attributes: parseJsonSafe<Record<string, unknown>>(
          product.attributes as string,
          {},
        ),
        optionNames: parseJsonSafe<string[]>(
          product.option_names as string,
          [],
        ),
        tags: parseJsonSafe<string[]>(product.tags as string, []),
        hsnCode: product.hsn_code,
        taxRateBp: product.tax_rate_bp,
        shippingClass: product.shipping_class,
        returnable: product.returnable === 1,
        returnWindowDays: product.return_window_days,
        countryOfOrigin: product.country_of_origin,
        warrantyMonths: product.warranty_months,
        seoTitle: product.seo_title,
        seoDescription: product.seo_description,
      },
      variants,
      images,
      sizeChart: sizeChart
        ? {
            ...sizeChart,
            headers: parseJsonSafe<string[]>(
              sizeChart.headers_json as string,
              [],
            ),
            rows: parseJsonSafe<string[][]>(sizeChart.rows_json as string, []),
          }
        : null,
      related,
      reviews: {
        count: reviewRows.length,
        avgRating,
        items: reviewRows,
      },
    };
  });

  app.get("/api/v1/catalog/search", async (req) => {
    const { q, limit } = z
      .object({
        q: z.string().trim().min(1).max(120),
        limit: z.coerce.number().int().min(1).max(48).default(24),
      })
      .parse(req.query);

    const ids = await searchProductIdsFts(db, q, limit);
    if (ids.length === 0) return { items: [], total: 0 };

    const placeholders = ids.map(() => "?").join(",");
    const rows = await db.all<{ id: string }>(
      `SELECT p.id, p.name, p.slug, c.name AS category_name, c.slug AS category_slug, b.name AS brand_name,
              (SELECT MIN(price_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS price_paise,
              (SELECT MIN(mrp_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS mrp_paise,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS image_url
         FROM products p
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN brands b ON b.id = p.brand_id
        WHERE p.id IN (${placeholders}) AND p.status = 'active'`,
      ...ids,
    );

    rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    return { items: rows, total: rows.length };
  });

  app.get("/api/v1/catalog/suggest", async (req) => {
    const { q } = z
      .object({ q: z.string().trim().min(2).max(80) })
      .parse(req.query);
    const ids = await searchProductIdsFts(db, q, 6);
    const products =
      ids.length > 0
        ? await db.all<{ id: string }>(
            `SELECT p.id, p.name, p.slug,
                    (SELECT MIN(price_paise) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS price_paise,
                    (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS image_url
               FROM products p
              WHERE p.id IN (${ids.map(() => "?").join(",")}) AND p.status = 'active'`,
            ...ids,
          )
        : [];
    products.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

    const categories = await db.all(
      `SELECT name, slug FROM categories WHERE is_active = 1 AND name LIKE ? LIMIT 4`,
      `%${q}%`,
    );
    const brands = await db.all(
      `SELECT name, slug FROM brands WHERE name LIKE ? LIMIT 4`,
      `%${q}%`,
    );

    return { products, categories, brands };
  });

  // ===== Admin Catalogue Routes =====
  app.get(
    "/api/v1/admin/products",
    { preHandler: requirePermission("catalog:read") },
    async (req) => {
      const q = z
        .object({
          status: z.string().optional(),
          search: z.string().optional(),
        })
        .parse(req.query);

      const canReadCost = hasPermission(req.auth!.role, "cost:read");

      const rows = await db.all<Record<string, unknown>>(
        `SELECT p.*, c.name AS category_name, c.family, b.name AS brand_name,
                (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id = p.id) AS variant_count,
                (SELECT COALESCE(SUM(il.on_hand - il.reserved), 0)
                   FROM product_variants pv
                   JOIN inventory_levels il ON il.variant_id = pv.id
                  WHERE pv.product_id = p.id) AS available_stock,
                (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id = p.id AND pv.cost_paise IS NULL) AS missing_cost_count,
                (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS image_url
           FROM products p
           JOIN categories c ON c.id = p.category_id
           LEFT JOIN brands b ON b.id = p.brand_id
          WHERE (? IS NULL OR p.status = ?)
            AND (? IS NULL OR p.name LIKE '%' || ? || '%' OR p.slug LIKE '%' || ? || '%')
          ORDER BY p.updated_at DESC`,
        q.status ?? null,
        q.status ?? null,
        q.search ?? null,
        q.search ?? null,
        q.search ?? null,
      );

      const items = rows.map((r) => {
        if (!canReadCost) {
          const { missing_cost_count: _m, ...rest } = r;
          return rest;
        }
        return r;
      });
      return { items };
    },
  );

  app.get(
    "/api/v1/admin/products/:id",
    { preHandler: requirePermission("catalog:read") },
    async (req, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const product = await db.get<Record<string, unknown>>(
        `SELECT p.*, c.family FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
        id,
      );
      if (!product) throw Errors.notFound("Product not found");

      const canReadCost = hasPermission(req.auth!.role, "cost:read");
      const variants = (
        await db.all<Record<string, unknown>>(
          `SELECT v.*, COALESCE(il.on_hand, 0) AS on_hand, COALESCE(il.reserved, 0) AS reserved,
                  COALESCE(il.avg_cost_paise, 0) AS avg_cost_paise
             FROM product_variants v
             LEFT JOIN inventory_levels il ON il.variant_id = v.id
            WHERE v.product_id = ?
            ORDER BY v.sku ASC`,
          id,
        )
      ).map((v) => {
        const parsed = {
          ...v,
          optionValues: parseJsonSafe<Record<string, string>>(
            v.option_values as string,
            {},
          ),
        };
        if (!canReadCost) {
          const {
            cost_paise: _c,
            avg_cost_paise: _a,
            ...rest
          } = parsed as Record<string, unknown>;
          return rest;
        }
        return parsed;
      });

      const images = await db.all(
        `SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC`,
        id,
      );

      reply.header("ETag", `"${String(product.updated_at)}"`);
      return {
        product: {
          ...product,
          attributes: parseJsonSafe(product.attributes as string, {}),
          optionNames: parseJsonSafe(product.option_names as string, []),
          tags: parseJsonSafe(product.tags as string, []),
        },
        variants,
        images,
      };
    },
  );

  app.post(
    "/api/v1/admin/products",
    { preHandler: requirePermission("catalog:write") },
    async (req, reply) => {
      const input = productCreateSchema.parse(req.body);
      const id = newId();
      const cleanDesc = sanitizeRichText(input.description ?? null);

      await db.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO products (
            id, category_id, brand_id, name, slug, short_description, description,
            attributes, option_names, hsn_code, tax_rate_bp, shipping_class,
            returnable, return_window_days, country_of_origin, warranty_months,
            status, tags, size_chart_id, seo_title, seo_description
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          input.categoryId,
          input.brandId ?? null,
          input.name,
          input.slug,
          input.shortDescription ?? null,
          cleanDesc,
          JSON.stringify(input.attributes),
          JSON.stringify(input.optionNames),
          input.hsnCode ?? null,
          input.taxRateBp,
          input.shippingClass,
          input.returnable ? 1 : 0,
          input.returnWindowDays ?? null,
          input.countryOfOrigin ?? null,
          input.warrantyMonths ?? null,
          input.status,
          JSON.stringify(input.tags),
          input.sizeChartId ?? null,
          input.seoTitle ?? input.name,
          input.seoDescription ?? input.shortDescription ?? null,
        );
        await syncProductToSearchIndex(tx, id);
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "product.created",
            entityType: "product",
            entityId: id,
            after: { name: input.name, slug: input.slug, status: input.status },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });

      return reply.code(201).send({ id });
    },
  );

  app.patch(
    "/api/v1/admin/products/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const input = productCreateSchema.partial().parse(req.body);

      const existing = await db.get<Record<string, unknown>>(
        `SELECT * FROM products WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("Product not found");

      const ifMatch = req.headers["if-match"];
      if (
        ifMatch &&
        ifMatch.replace(/"/g, "") !== String(existing.updated_at)
      ) {
        throw Errors.conflict(
          "This product was modified by someone else. Reload before saving.",
        );
      }

      const now = new Date().toISOString();
      await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE products
              SET category_id = COALESCE(?, category_id),
                  brand_id = CASE WHEN ? = 1 THEN ? ELSE brand_id END,
                  name = COALESCE(?, name),
                  slug = COALESCE(?, slug),
                  short_description = CASE WHEN ? = 1 THEN ? ELSE short_description END,
                  description = CASE WHEN ? = 1 THEN ? ELSE description END,
                  attributes = COALESCE(?, attributes),
                  option_names = COALESCE(?, option_names),
                  hsn_code = CASE WHEN ? = 1 THEN ? ELSE hsn_code END,
                  tax_rate_bp = COALESCE(?, tax_rate_bp),
                  shipping_class = COALESCE(?, shipping_class),
                  returnable = COALESCE(?, returnable),
                  return_window_days = CASE WHEN ? = 1 THEN ? ELSE return_window_days END,
                  country_of_origin = CASE WHEN ? = 1 THEN ? ELSE country_of_origin END,
                  warranty_months = CASE WHEN ? = 1 THEN ? ELSE warranty_months END,
                  status = COALESCE(?, status),
                  tags = COALESCE(?, tags),
                  size_chart_id = CASE WHEN ? = 1 THEN ? ELSE size_chart_id END,
                  seo_title = CASE WHEN ? = 1 THEN ? ELSE seo_title END,
                  seo_description = CASE WHEN ? = 1 THEN ? ELSE seo_description END,
                  updated_at = ?
            WHERE id = ?`,
          input.categoryId ?? null,
          input.brandId !== undefined ? 1 : 0,
          input.brandId ?? null,
          input.name ?? null,
          input.slug ?? null,
          input.shortDescription !== undefined ? 1 : 0,
          input.shortDescription ?? null,
          input.description !== undefined ? 1 : 0,
          input.description === undefined
            ? null
            : sanitizeRichText(input.description),
          input.attributes ? JSON.stringify(input.attributes) : null,
          input.optionNames ? JSON.stringify(input.optionNames) : null,
          input.hsnCode !== undefined ? 1 : 0,
          input.hsnCode ?? null,
          input.taxRateBp ?? null,
          input.shippingClass ?? null,
          input.returnable === undefined ? null : input.returnable ? 1 : 0,
          input.returnWindowDays !== undefined ? 1 : 0,
          input.returnWindowDays ?? null,
          input.countryOfOrigin !== undefined ? 1 : 0,
          input.countryOfOrigin ?? null,
          input.warrantyMonths !== undefined ? 1 : 0,
          input.warrantyMonths ?? null,
          input.status ?? null,
          input.tags ? JSON.stringify(input.tags) : null,
          input.sizeChartId !== undefined ? 1 : 0,
          input.sizeChartId ?? null,
          input.seoTitle !== undefined ? 1 : 0,
          input.seoTitle ?? null,
          input.seoDescription !== undefined ? 1 : 0,
          input.seoDescription ?? null,
          now,
          id,
        );

        await syncProductToSearchIndex(tx, id);
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "product.updated",
            entityType: "product",
            entityId: id,
            before: { name: existing.name, status: existing.status },
            after: input,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });

      reply.header("ETag", `"${now}"`);
      return { updated: true, updatedAt: now };
    },
  );

  app.delete(
    "/api/v1/admin/products/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get<{ id: string; status: string }>(
        `SELECT id, status FROM products WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("Product not found");

      // Always archive rather than hard-delete if order or stock movement history exists (PRD BR-15)
      const hasHistory = await db.get(
        `SELECT 1 FROM product_variants pv
           LEFT JOIN order_items oi ON oi.variant_id = pv.id
           LEFT JOIN inventory_movements im ON im.variant_id = pv.id
          WHERE pv.product_id = ? AND (oi.id IS NOT NULL OR im.id IS NOT NULL)
          LIMIT 1`,
        id,
      );

      return await db.transaction(async (tx) => {
        if (hasHistory) {
          await tx.run(
            `UPDATE products SET status = 'archived', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
            id,
          );
          await syncProductToSearchIndex(tx, id);
          await app.ctx.auditRepo.insert(
            {
              actorId: req.auth!.userId,
              action: "product.archived",
              entityType: "product",
              entityId: id,
              before: { status: existing.status },
              after: { status: "archived" },
              ip: req.ip,
              userAgent: req.headers["user-agent"] ?? null,
            },
            tx,
          );
          return { archived: true, deleted: false };
        }
        await tx.run(
          `DELETE FROM inventory_levels WHERE variant_id IN (SELECT id FROM product_variants WHERE product_id = ?)`,
          id,
        );
        await tx.run(`DELETE FROM products WHERE id = ?`, id);
        await syncProductToSearchIndex(tx, id);
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "product.deleted",
            entityType: "product",
            entityId: id,
            before: existing,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
        return { archived: false, deleted: true };
      });
    },
  );

  app.post(
    "/api/v1/admin/products/:id/variants",
    { preHandler: requirePermission("catalog:write") },
    async (req, reply) => {
      const { id: productId } = z
        .object({ id: z.string().min(1) })
        .parse(req.params);
      const input = variantInputSchema.parse(req.body);
      const variantId = newId();

      try {
        await db.transaction(async (tx) => {
          await tx.run(
            `INSERT INTO product_variants (id, product_id, sku, barcode, option_values, mrp_paise, price_paise, cost_paise, weight_g, low_stock_threshold, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            variantId,
            productId,
            input.sku,
            input.barcode ?? null,
            JSON.stringify(input.optionValues),
            input.mrpPaise,
            input.pricePaise,
            input.costPaise ?? null,
            input.weightG ?? null,
            input.lowStockThreshold,
            input.isActive ? 1 : 0,
          );
          await tx.run(
            `INSERT INTO inventory_levels (variant_id, on_hand, reserved, avg_cost_paise) VALUES (?, 0, 0, ?)`,
            variantId,
            input.costPaise ?? 0,
          );

          await syncProductToSearchIndex(tx, productId);
          await app.ctx.auditRepo.insert(
            {
              actorId: req.auth!.userId,
              action: "variant.created",
              entityType: "product_variant",
              entityId: variantId,
              after: {
                productId,
                sku: input.sku,
                pricePaise: input.pricePaise,
              },
              ip: req.ip,
              userAgent: req.headers["user-agent"] ?? null,
            },
            tx,
          );
        });
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("UNIQUE")) {
          throw Errors.conflict(`SKU "${input.sku}" already exists`);
        }
        throw err;
      }

      return reply.code(201).send({ id: variantId });
    },
  );

  app.patch(
    "/api/v1/admin/variants/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const input = z
        .object({
          sku: z.string().trim().min(2).max(64).optional(),
          optionValues: z.record(z.string(), z.string()).optional(),
          mrpPaise: z.number().int().min(0).optional(),
          pricePaise: z.number().int().min(0).optional(),
          costPaise: z.number().int().min(0).nullable().optional(),
          weightG: z.number().int().min(0).nullable().optional(),
          lowStockThreshold: z.number().int().min(0).optional(),
          isActive: z.boolean().optional(),
        })
        .strict()
        .parse(req.body);

      const existing = await db.get<{
        id: string;
        product_id: string;
        mrp_paise: number;
        price_paise: number;
        cost_paise: number | null;
      }>(`SELECT * FROM product_variants WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Variant not found");

      const nextMrp = input.mrpPaise ?? existing.mrp_paise;
      const nextPrice = input.pricePaise ?? existing.price_paise;
      if (nextPrice > nextMrp) {
        throw Errors.validation("Selling price cannot exceed MRP");
      }

      await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE product_variants
              SET sku = COALESCE(?, sku),
                  option_values = COALESCE(?, option_values),
                  mrp_paise = ?,
                  price_paise = ?,
                  cost_paise = ?,
                  weight_g = CASE WHEN ? = 1 THEN ? ELSE weight_g END,
                  low_stock_threshold = COALESCE(?, low_stock_threshold),
                  is_active = COALESCE(?, is_active),
                  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE id = ?`,
          input.sku ?? null,
          input.optionValues ? JSON.stringify(input.optionValues) : null,
          nextMrp,
          nextPrice,
          input.costPaise === undefined ? existing.cost_paise : input.costPaise,
          input.weightG !== undefined ? 1 : 0,
          input.weightG ?? null,
          input.lowStockThreshold ?? null,
          input.isActive === undefined ? null : input.isActive ? 1 : 0,
          id,
        );
        await syncProductToSearchIndex(tx, existing.product_id);
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "variant.updated",
            entityType: "product_variant",
            entityId: id,
            before: existing,
            after: input,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return { updated: true };
    },
  );

  app.delete(
    "/api/v1/admin/variants/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get<{
        id: string;
        product_id: string;
        sku: string;
      }>(`SELECT id, product_id, sku FROM product_variants WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Variant not found");

      const hasHistory = await db.get(
        `SELECT 1 FROM order_items WHERE variant_id = ?
         UNION ALL
         SELECT 1 FROM inventory_movements WHERE variant_id = ?
         LIMIT 1`,
        id,
        id,
      );

      return await db.transaction(async (tx) => {
        if (hasHistory) {
          await tx.run(
            `UPDATE product_variants SET is_active = 0, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`,
            id,
          );
          await syncProductToSearchIndex(tx, existing.product_id);
          await app.ctx.auditRepo.insert(
            {
              actorId: req.auth!.userId,
              action: "variant.deactivated",
              entityType: "product_variant",
              entityId: id,
              before: existing,
              ip: req.ip,
              userAgent: req.headers["user-agent"] ?? null,
            },
            tx,
          );
          return { deactivated: true, deleted: false };
        }
        await tx.run(`DELETE FROM inventory_levels WHERE variant_id = ?`, id);
        await tx.run(`DELETE FROM product_variants WHERE id = ?`, id);
        await syncProductToSearchIndex(tx, existing.product_id);
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "variant.deleted",
            entityType: "product_variant",
            entityId: id,
            before: existing,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
        return { deactivated: false, deleted: true };
      });
    },
  );

  app.post(
    "/api/v1/admin/products/:id/images",
    { preHandler: requirePermission("catalog:write") },
    async (req, reply) => {
      const { id: productId } = z
        .object({ id: z.string().min(1) })
        .parse(req.params);
      const body = z
        .object({
          url: z.string().min(1),
          alt: z.string().max(200).optional(),
          variantId: z.string().nullable().optional(),
          width: z.number().int().optional(),
          height: z.number().int().optional(),
        })
        .strict()
        .parse(req.body);

      const countRow = (await db.get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM product_images WHERE product_id = ?`,
        productId,
      )) ?? { c: 0 };
      const imageId = newId();
      await db.run(
        `INSERT INTO product_images (id, product_id, variant_id, url, alt, width, height, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        imageId,
        productId,
        body.variantId ?? null,
        body.url,
        body.alt ?? null,
        body.width ?? 800,
        body.height ?? 1000,
        countRow.c,
      );
      return reply.code(201).send({ id: imageId });
    },
  );

  app.patch(
    "/api/v1/admin/images/reorder",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { imageIds } = z
        .object({ imageIds: z.array(z.string().min(1)).min(1) })
        .parse(req.body);
      await db.transaction(async (tx) => {
        for (let idx = 0; idx < imageIds.length; idx++) {
          await tx.run(
            `UPDATE product_images SET sort_order = ? WHERE id = ?`,
            idx,
            imageIds[idx]!,
          );
        }
      });
      return { reordered: true };
    },
  );

  app.delete(
    "/api/v1/admin/products/:id/images/:imageId",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id: productId, imageId } = z
        .object({ id: z.string().min(1), imageId: z.string().min(1) })
        .parse(req.params);
      const existing = await db.get(
        `SELECT * FROM product_images WHERE id = ? AND product_id = ?`,
        imageId,
        productId,
      );
      if (!existing) throw Errors.notFound("Image not found");

      await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE product_variants SET image_id = NULL WHERE image_id = ?`,
          imageId,
        );
        await tx.run(`DELETE FROM product_images WHERE id = ?`, imageId);
        const remaining = await tx.all<{ id: string }>(
          `SELECT id FROM product_images WHERE product_id = ? ORDER BY sort_order ASC`,
          productId,
        );
        for (let idx = 0; idx < remaining.length; idx++) {
          await tx.run(
            `UPDATE product_images SET sort_order = ? WHERE id = ?`,
            idx,
            remaining[idx]!.id,
          );
        }
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "product_image.deleted",
            entityType: "product_image",
            entityId: imageId,
            before: existing,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return { deleted: true };
    },
  );

  app.get(
    "/api/v1/admin/categories",
    { preHandler: requirePermission("catalog:read") },
    async () => {
      return {
        items: await db.all(`SELECT * FROM categories ORDER BY sort_order ASC`),
      };
    },
  );

  app.post(
    "/api/v1/admin/categories",
    { preHandler: requirePermission("catalog:write") },
    async (req, reply) => {
      const input = categoryInputSchema.parse(req.body);
      const id = newId();
      try {
        await db.run(
          `INSERT INTO categories (id, parent_id, name, slug, family, sort_order, is_active, image_url, seo_title, seo_description)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          input.parentId ?? null,
          input.name,
          input.slug,
          input.family,
          input.sortOrder,
          input.isActive ? 1 : 0,
          input.imageUrl ?? null,
          input.seoTitle ?? null,
          input.seoDescription ?? null,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("UNIQUE")) {
          throw Errors.conflict(`Category slug "${input.slug}" already exists`);
        }
        throw err;
      }
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "category.created",
        entityType: "category",
        entityId: id,
        after: input,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return reply.code(201).send({ id });
    },
  );

  app.patch(
    "/api/v1/admin/categories/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const input = categoryInputSchema.partial().parse(req.body);
      const existing = await db.get(
        `SELECT * FROM categories WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("Category not found");

      try {
        await db.run(
          `UPDATE categories
              SET name = COALESCE(?, name),
                  slug = COALESCE(?, slug),
                  family = COALESCE(?, family),
                  sort_order = COALESCE(?, sort_order),
                  is_active = COALESCE(?, is_active),
                  image_url = CASE WHEN ? = 1 THEN ? ELSE image_url END,
                  seo_title = CASE WHEN ? = 1 THEN ? ELSE seo_title END,
                  seo_description = CASE WHEN ? = 1 THEN ? ELSE seo_description END
            WHERE id = ?`,
          input.name ?? null,
          input.slug ?? null,
          input.family ?? null,
          input.sortOrder ?? null,
          input.isActive === undefined ? null : input.isActive ? 1 : 0,
          input.imageUrl !== undefined ? 1 : 0,
          input.imageUrl ?? null,
          input.seoTitle !== undefined ? 1 : 0,
          input.seoTitle ?? null,
          input.seoDescription !== undefined ? 1 : 0,
          input.seoDescription ?? null,
          id,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("UNIQUE")) {
          throw Errors.conflict(`Category slug "${input.slug}" already exists`);
        }
        throw err;
      }

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "category.updated",
        entityType: "category",
        entityId: id,
        before: existing,
        after: input,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { updated: true };
    },
  );

  app.delete(
    "/api/v1/admin/categories/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get(
        `SELECT * FROM categories WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("Category not found");

      const linked = await db.get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM products WHERE category_id = ?`,
        id,
      );
      if ((linked?.c ?? 0) > 0) {
        throw Errors.conflict(
          `Cannot delete category while ${linked!.c} product(s) belong to it. Reassign products first or set it inactive.`,
        );
      }

      await db.run(`DELETE FROM categories WHERE id = ?`, id);
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "category.deleted",
        entityType: "category",
        entityId: id,
        before: existing,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { deleted: true };
    },
  );

  app.get(
    "/api/v1/admin/brands",
    { preHandler: requirePermission("catalog:read") },
    async () => {
      return {
        items: await db.all(`SELECT * FROM brands ORDER BY name ASC`),
      };
    },
  );

  app.post(
    "/api/v1/admin/brands",
    { preHandler: requirePermission("catalog:write") },
    async (req, reply) => {
      const input = z
        .object({
          name: z.string().trim().min(1).max(100),
          slug: z
            .string()
            .trim()
            .min(1)
            .max(120)
            .regex(/^[a-z0-9-]+$/),
        })
        .strict()
        .parse(req.body);
      const id = newId();
      try {
        await db.run(
          `INSERT INTO brands (id, name, slug) VALUES (?, ?, ?)`,
          id,
          input.name,
          input.slug,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("UNIQUE")) {
          throw Errors.conflict(`Brand slug "${input.slug}" already exists`);
        }
        throw err;
      }
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "brand.created",
        entityType: "brand",
        entityId: id,
        after: input,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return reply.code(201).send({ id });
    },
  );

  app.patch(
    "/api/v1/admin/brands/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const input = z
        .object({
          name: z.string().trim().min(1).max(100).optional(),
          slug: z
            .string()
            .trim()
            .min(1)
            .max(120)
            .regex(/^[a-z0-9-]+$/)
            .optional(),
        })
        .strict()
        .parse(req.body);
      const existing = await db.get(`SELECT * FROM brands WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Brand not found");

      try {
        await db.run(
          `UPDATE brands SET name = COALESCE(?, name), slug = COALESCE(?, slug) WHERE id = ?`,
          input.name ?? null,
          input.slug ?? null,
          id,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("UNIQUE")) {
          throw Errors.conflict(`Brand slug "${input.slug}" already exists`);
        }
        throw err;
      }
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "brand.updated",
        entityType: "brand",
        entityId: id,
        before: existing,
        after: input,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { updated: true };
    },
  );

  app.delete(
    "/api/v1/admin/brands/:id",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get(`SELECT * FROM brands WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Brand not found");

      await db.transaction(async (tx) => {
        const affected = await tx.all<{ id: string }>(
          `SELECT id FROM products WHERE brand_id = ?`,
          id,
        );
        await tx.run(
          `UPDATE products SET brand_id = NULL WHERE brand_id = ?`,
          id,
        );
        await tx.run(`DELETE FROM brands WHERE id = ?`, id);
        for (const row of affected) {
          await syncProductToSearchIndex(tx, row.id);
        }
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "brand.deleted",
            entityType: "brand",
            entityId: id,
            before: existing,
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return { deleted: true };
    },
  );

  // P1: CSV Import (dry-run + commit) & Export
  app.get(
    "/api/v1/admin/products/export",
    { preHandler: requirePermission("catalog:read") },
    async (req, reply) => {
      const canReadCost = hasPermission(req.auth!.role, "cost:read");
      const rows = await db.all<Record<string, unknown>>(
        `SELECT p.slug, p.name, c.slug AS category_slug, b.slug AS brand_slug, p.status, p.hsn_code, p.tax_rate_bp,
                v.sku, v.mrp_paise, v.price_paise, v.cost_paise, COALESCE(il.on_hand, 0) AS on_hand
           FROM product_variants v
           JOIN products p ON p.id = v.product_id
           JOIN categories c ON c.id = p.category_id
           LEFT JOIN brands b ON b.id = p.brand_id
           LEFT JOIN inventory_levels il ON il.variant_id = v.id
          ORDER BY p.name ASC, v.sku ASC`,
      );

      const cleaned = rows.map((r) => {
        if (!canReadCost) {
          const { cost_paise: _c, ...rest } = r;
          return rest;
        }
        return r;
      });
      const csv = stringifyCsv(cleaned, { header: true });
      return reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header(
          "Content-Disposition",
          'attachment; filename="stylish-world-products.csv"',
        )
        .send(csv);
    },
  );

  app.post(
    "/api/v1/admin/products/import",
    { preHandler: requirePermission("catalog:write") },
    async (req) => {
      const body = z
        .object({
          csv: z.string().min(1),
          dryRun: z.boolean().default(true),
        })
        .strict()
        .parse(req.body);

      const records = parseCsv(body.csv, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Array<Record<string, string>>;
      const errors: Array<{ row: number; message: string }> = [];
      const validRows: Array<{
        sku: string;
        pricePaise: number;
        mrpPaise: number;
        costPaise: number | null;
      }> = [];

      records.forEach((rec, i) => {
        const rowNum = i + 2;
        if (!rec.sku) {
          errors.push({ row: rowNum, message: "Missing sku" });
          return;
        }
        const pricePaise = Number(rec.price_paise);
        const mrpPaise = Number(rec.mrp_paise);
        const costPaise = rec.cost_paise ? Number(rec.cost_paise) : null;
        if (
          !Number.isSafeInteger(pricePaise) ||
          !Number.isSafeInteger(mrpPaise) ||
          pricePaise > mrpPaise
        ) {
          errors.push({
            row: rowNum,
            message: "Invalid integer paise price/MRP",
          });
          return;
        }
        validRows.push({ sku: rec.sku, pricePaise, mrpPaise, costPaise });
      });

      if (body.dryRun || errors.length > 0) {
        return {
          dryRun: true,
          totalRows: records.length,
          validCount: validRows.length,
          errors,
        };
      }

      const updated = await db.transaction(async (tx) => {
        let count = 0;
        for (const r of validRows) {
          const res = await tx.run(
            `UPDATE product_variants SET price_paise = ?, mrp_paise = ?, cost_paise = COALESCE(?, cost_paise), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE sku = ?`,
            r.pricePaise,
            r.mrpPaise,
            r.costPaise,
            r.sku,
          );
          count += res.changes;
        }
        await rebuildSearchIndex(tx);
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "products.csv_imported",
            entityType: "product_variant",
            after: { updated: count },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
        return count;
      });

      return { dryRun: false, updated, errors: [] };
    },
  );
}
