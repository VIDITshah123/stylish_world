import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  couponCreateSchema,
  type CouponInput,
  type CouponType,
} from "@stylish-world/shared";
import type { SqlExecutor } from "../../db/connection.js";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import { requirePermission } from "../auth/middleware.js";

export interface ValidatedCouponResult {
  couponId: string;
  coupon: CouponInput;
}

export async function validateCouponForBag(
  db: SqlExecutor,
  rawCode: string,
  userId: string | null,
  subtotalPaise: number,
): Promise<ValidatedCouponResult> {
  const code = rawCode.trim().toUpperCase();
  const row = await db.get<{
    id: string;
    code: string;
    type: CouponType;
    value: number;
    max_discount_paise: number | null;
    min_subtotal_paise: number;
    starts_at: string | null;
    ends_at: string | null;
    usage_limit: number | null;
    per_user_limit: number;
    scope: string;
  }>(
    `SELECT * FROM coupons WHERE code = ? COLLATE NOCASE AND is_active = 1`,
    code,
  );

  if (!row) {
    throw Errors.businessRule("This coupon code is not valid.");
  }

  const nowIso = new Date().toISOString();
  if (row.starts_at && row.starts_at > nowIso) {
    throw Errors.businessRule("This coupon is not active yet.");
  }
  if (row.ends_at && row.ends_at < nowIso) {
    throw Errors.businessRule("This code has expired.");
  }
  if (subtotalPaise < row.min_subtotal_paise) {
    throw Errors.businessRule(
      `Minimum bag value of ₹${Math.ceil(row.min_subtotal_paise / 100)} required for ${row.code}.`,
    );
  }

  if (row.usage_limit !== null) {
    const totalUsed = await db.get<{ c: number }>(
      `SELECT COUNT(*) AS c FROM coupon_redemptions WHERE coupon_id = ? AND status = 'active'`,
      row.id,
    );
    if ((totalUsed?.c ?? 0) >= row.usage_limit) {
      throw Errors.businessRule("This coupon has reached its usage limit.");
    }
  }

  if (userId) {
    const userUsed = await db.get<{ c: number }>(
      `SELECT COUNT(*) AS c FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ? AND status = 'active'`,
      row.id,
      userId,
    );
    if ((userUsed?.c ?? 0) >= row.per_user_limit) {
      throw Errors.businessRule(
        "You have already used this coupon the maximum number of times.",
      );
    }
  }

  return {
    couponId: row.id,
    coupon: {
      code: row.code,
      type: row.type,
      value: row.value,
      maxDiscountPaise: row.max_discount_paise,
      minSubtotalPaise: row.min_subtotal_paise,
      scope: JSON.parse(row.scope) as CouponInput["scope"],
    },
  };
}

export async function registerCouponRoutes(
  app: FastifyInstance,
): Promise<void> {
  const db = app.ctx.sqlite;

  app.get(
    "/api/v1/admin/coupons",
    { preHandler: requirePermission("coupons:write") },
    async () => {
      const items = await db.all(
        `SELECT c.*,
                (SELECT COUNT(*) FROM coupon_redemptions cr WHERE cr.coupon_id = c.id AND cr.status = 'active') AS redemptions_count,
                (SELECT COALESCE(SUM(cr.discount_paise), 0) FROM coupon_redemptions cr WHERE cr.coupon_id = c.id AND cr.status = 'active') AS total_discount_paise
           FROM coupons c
          ORDER BY c.is_active DESC, c.code ASC`,
      );
      return { items };
    },
  );

  app.post(
    "/api/v1/admin/coupons",
    { preHandler: requirePermission("coupons:write") },
    async (req, reply) => {
      const input = couponCreateSchema.parse(req.body);
      const id = newId();
      try {
        await db.run(
          `INSERT INTO coupons (id, code, type, value, max_discount_paise, min_subtotal_paise, starts_at, ends_at, usage_limit, per_user_limit, scope, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          input.code,
          input.type,
          input.value,
          input.maxDiscountPaise ?? null,
          input.minSubtotalPaise,
          input.startsAt ?? null,
          input.endsAt ?? null,
          input.usageLimit ?? null,
          input.perUserLimit,
          JSON.stringify(input.scope),
          input.isActive ? 1 : 0,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes("UNIQUE")) {
          throw Errors.conflict(`Coupon "${input.code}" already exists`);
        }
        throw err;
      }

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "coupon.created",
        entityType: "coupon",
        entityId: id,
        after: input,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });

      return reply.code(201).send({ id });
    },
  );

  app.patch(
    "/api/v1/admin/coupons/:id",
    { preHandler: requirePermission("coupons:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const body = couponCreateSchema.partial().parse(req.body);
      const existing = await db.get(`SELECT * FROM coupons WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Coupon not found");

      await db.run(
        `UPDATE coupons
            SET code = COALESCE(?, code),
                type = COALESCE(?, type),
                value = COALESCE(?, value),
                max_discount_paise = CASE WHEN ? = 1 THEN ? ELSE max_discount_paise END,
                min_subtotal_paise = COALESCE(?, min_subtotal_paise),
                per_user_limit = COALESCE(?, per_user_limit),
                is_active = COALESCE(?, is_active),
                starts_at = CASE WHEN ? = 1 THEN ? ELSE starts_at END,
                ends_at = CASE WHEN ? = 1 THEN ? ELSE ends_at END,
                usage_limit = CASE WHEN ? = 1 THEN ? ELSE usage_limit END
          WHERE id = ?`,
        body.code ?? null,
        body.type ?? null,
        body.value ?? null,
        body.maxDiscountPaise !== undefined ? 1 : 0,
        body.maxDiscountPaise ?? null,
        body.minSubtotalPaise ?? null,
        body.perUserLimit ?? null,
        body.isActive === undefined ? null : body.isActive ? 1 : 0,
        body.startsAt !== undefined ? 1 : 0,
        body.startsAt ?? null,
        body.endsAt !== undefined ? 1 : 0,
        body.endsAt ?? null,
        body.usageLimit !== undefined ? 1 : 0,
        body.usageLimit ?? null,
        id,
      );

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "coupon.updated",
        entityType: "coupon",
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
    "/api/v1/admin/coupons/:id",
    { preHandler: requirePermission("coupons:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get(`SELECT * FROM coupons WHERE id = ?`, id);
      if (!existing) throw Errors.notFound("Coupon not found");

      const used = await db.get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM coupon_redemptions WHERE coupon_id = ?`,
        id,
      );
      if ((used?.c ?? 0) > 0) {
        await db.run(`UPDATE coupons SET is_active = 0 WHERE id = ?`, id);
        await app.ctx.auditRepo.insert({
          actorId: req.auth!.userId,
          action: "coupon.deactivated",
          entityType: "coupon",
          entityId: id,
          before: existing,
          ip: req.ip,
          userAgent: req.headers["user-agent"] ?? null,
        });
        return { deactivated: true, deleted: false };
      }

      await db.run(`DELETE FROM coupons WHERE id = ?`, id);
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "coupon.deleted",
        entityType: "coupon",
        entityId: id,
        before: existing,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { deactivated: false, deleted: true };
    },
  );

  app.get(
    "/api/v1/admin/coupons/:id/performance",
    { preHandler: requirePermission("coupons:write") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const stats = await db.get(
        `SELECT COUNT(*) AS order_count,
                COALESCE(SUM(o.total_paise), 0) AS revenue_paise,
                COALESCE(SUM(cr.discount_paise), 0) AS discount_paise
           FROM coupon_redemptions cr
           JOIN orders o ON o.id = cr.order_id
          WHERE cr.coupon_id = ? AND cr.status = 'active'
            AND o.status NOT IN ('pending_payment','awaiting_verification','cancelled')`,
        id,
      );
      return { stats };
    },
  );
}
