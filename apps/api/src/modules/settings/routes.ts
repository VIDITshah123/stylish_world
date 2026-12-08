import path from "node:path";
import type { FastifyInstance } from "fastify";
import { parse as parseCsv } from "csv-parse/sync";
import { z } from "zod";
import type { SqlExecutor } from "../../db/connection.js";
import { backupSqliteDatabase } from "../../db/sqlite-specific/index.js";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import {
  requireAnyPermission,
  requirePermission,
  requireStepUpAuth,
} from "../auth/middleware.js";

export async function getSettingValue<T>(
  db: SqlExecutor,
  key: string,
  fallback: T,
): Promise<T> {
  const row = await db.get<{ value: string }>(
    `SELECT value FROM settings WHERE key = ?`,
    key,
  );
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function registerSettingsRoutes(
  app: FastifyInstance,
): Promise<void> {
  const db = app.ctx.sqlite;

  app.get(
    "/api/v1/admin/settings",
    { preHandler: requirePermission("settings:manage") },
    async () => {
      const rows = await db.all<{
        key: string;
        value: string;
        updated_by: string | null;
        updated_at: string | null;
      }>(`SELECT key, value, updated_by, updated_at FROM settings`);
      const map: Record<string, unknown> = {};
      for (const r of rows) {
        map[r.key] = JSON.parse(r.value);
      }
      return { settings: map };
    },
  );

  app.patch(
    "/api/v1/admin/settings/:key",
    { preHandler: [requirePermission("settings:manage"), requireStepUpAuth()] },
    async (req) => {
      const { key } = z
        .object({ key: z.string().min(1).max(60) })
        .parse(req.params);
      const value = z.record(z.unknown()).parse(req.body);
      const before = await getSettingValue<unknown>(db, key, null);

      await db.run(
        `INSERT INTO settings (key, value, updated_by, updated_at)
         VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        key,
        JSON.stringify(value),
        req.auth!.userId,
      );

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "settings.updated",
        entityType: "setting",
        entityId: key,
        before,
        after: value,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });

      return { updated: true, key, value };
    },
  );

  // Shipping rules & pincodes
  app.get(
    "/api/v1/admin/shipping/rules",
    { preHandler: requireAnyPermission(["settings:manage", "orders:read"]) },
    async () => {
      return {
        items: await db.all(
          `SELECT * FROM shipping_rules ORDER BY sort_order ASC`,
        ),
      };
    },
  );

  app.post(
    "/api/v1/admin/shipping/rules",
    { preHandler: requirePermission("settings:manage") },
    async (req, reply) => {
      const body = z
        .object({
          name: z.string().min(2).max(100),
          shippingClass: z
            .enum(["standard", "fragile", "restricted"])
            .default("standard"),
          flatRatePaise: z.number().int().min(0),
          freeAbovePaise: z.number().int().min(0).nullable().optional(),
          isActive: z.boolean().default(true),
        })
        .strict()
        .parse(req.body);

      const id = newId();
      await db.run(
        `INSERT INTO shipping_rules (id, name, shipping_class, flat_rate_paise, free_above_paise, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        body.name,
        body.shippingClass,
        body.flatRatePaise,
        body.freeAbovePaise ?? null,
        body.isActive ? 1 : 0,
      );
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "shipping.rule_created",
        entityType: "shipping_rule",
        entityId: id,
        after: body,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return reply.code(201).send({ id });
    },
  );

  app.patch(
    "/api/v1/admin/shipping/rules/:id",
    { preHandler: requirePermission("settings:manage") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const body = z
        .object({
          name: z.string().min(2).max(100).optional(),
          shippingClass: z
            .enum(["standard", "fragile", "restricted"])
            .optional(),
          flatRatePaise: z.number().int().min(0).optional(),
          freeAbovePaise: z.number().int().min(0).nullable().optional(),
          isActive: z.boolean().optional(),
        })
        .strict()
        .parse(req.body);

      const existing = await db.get(
        `SELECT * FROM shipping_rules WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("Shipping rule not found");

      await db.run(
        `UPDATE shipping_rules
            SET name = COALESCE(?, name),
                shipping_class = COALESCE(?, shipping_class),
                flat_rate_paise = COALESCE(?, flat_rate_paise),
                free_above_paise = CASE WHEN ? = 1 THEN ? ELSE free_above_paise END,
                is_active = COALESCE(?, is_active)
          WHERE id = ?`,
        body.name ?? null,
        body.shippingClass ?? null,
        body.flatRatePaise ?? null,
        body.freeAbovePaise !== undefined ? 1 : 0,
        body.freeAbovePaise ?? null,
        body.isActive === undefined ? null : body.isActive ? 1 : 0,
        id,
      );

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "shipping.rule_updated",
        entityType: "shipping_rule",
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
    "/api/v1/admin/shipping/rules/:id",
    { preHandler: requirePermission("settings:manage") },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const existing = await db.get(
        `SELECT * FROM shipping_rules WHERE id = ?`,
        id,
      );
      if (!existing) throw Errors.notFound("Shipping rule not found");
      await db.run(`DELETE FROM shipping_rules WHERE id = ?`, id);
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "shipping.rule_deleted",
        entityType: "shipping_rule",
        entityId: id,
        before: existing,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { deleted: true };
    },
  );

  app.get(
    "/api/v1/admin/shipping/pincodes",
    { preHandler: requireAnyPermission(["settings:manage", "orders:read"]) },
    async (req) => {
      const { q } = z.object({ q: z.string().optional() }).parse(req.query);
      const items = await db.all(
        `SELECT * FROM serviceable_pincodes
          WHERE (? IS NULL OR pincode LIKE ? || '%' OR city LIKE '%' || ? || '%')
          ORDER BY pincode ASC
          LIMIT 100`,
        q ?? null,
        q ?? null,
        q ?? null,
      );
      return { items };
    },
  );

  app.post(
    "/api/v1/admin/shipping/pincodes",
    { preHandler: requirePermission("settings:manage") },
    async (req) => {
      const body = z
        .object({
          csv: z.string().min(1),
        })
        .strict()
        .parse(req.body);

      const rows = parseCsv(body.csv, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Array<Record<string, string>>;
      let count = 0;
      await db.transaction(async (tx) => {
        for (const r of rows) {
          if (!r.pincode || !/^\d{6}$/.test(r.pincode)) continue;
          await tx.run(
            `INSERT INTO serviceable_pincodes (pincode, state_code, city, cod_allowed, restricted_allowed, eta_min_days, eta_max_days, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)
             ON CONFLICT(pincode) DO UPDATE SET
               state_code = excluded.state_code,
               city = excluded.city,
               cod_allowed = excluded.cod_allowed,
               restricted_allowed = excluded.restricted_allowed,
               eta_min_days = excluded.eta_min_days,
               eta_max_days = excluded.eta_max_days,
               is_active = 1`,
            r.pincode,
            r.state_code ?? null,
            r.city ?? null,
            r.cod_allowed === "0" ? 0 : 1,
            r.restricted_allowed === "0" ? 0 : 1,
            Number(r.eta_min_days || 2),
            Number(r.eta_max_days || 5),
          );
          count++;
        }
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "shipping.pincodes_imported",
            entityType: "serviceable_pincodes",
            after: { count },
            ip: req.ip,
            userAgent: req.headers["user-agent"] ?? null,
          },
          tx,
        );
      });
      return { imported: count };
    },
  );

  app.put(
    "/api/v1/admin/shipping/pincodes/:pincode",
    { preHandler: requirePermission("settings:manage") },
    async (req) => {
      const { pincode } = z
        .object({ pincode: z.string().regex(/^\d{6}$/) })
        .parse(req.params);
      const body = z
        .object({
          city: z.string().trim().max(80).nullable().optional(),
          stateCode: z.string().trim().max(10).nullable().optional(),
          codAllowed: z.boolean().default(true),
          restrictedAllowed: z.boolean().default(true),
          etaMinDays: z.number().int().min(1).max(30).default(2),
          etaMaxDays: z.number().int().min(1).max(45).default(5),
          isActive: z.boolean().default(true),
        })
        .strict()
        .parse(req.body);

      const before = await db.get(
        `SELECT * FROM serviceable_pincodes WHERE pincode = ?`,
        pincode,
      );

      await db.run(
        `INSERT INTO serviceable_pincodes (pincode, state_code, city, cod_allowed, restricted_allowed, eta_min_days, eta_max_days, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(pincode) DO UPDATE SET
           state_code = excluded.state_code,
           city = excluded.city,
           cod_allowed = excluded.cod_allowed,
           restricted_allowed = excluded.restricted_allowed,
           eta_min_days = excluded.eta_min_days,
           eta_max_days = excluded.eta_max_days,
           is_active = excluded.is_active`,
        pincode,
        body.stateCode ?? null,
        body.city ?? null,
        body.codAllowed ? 1 : 0,
        body.restrictedAllowed ? 1 : 0,
        body.etaMinDays,
        body.etaMaxDays,
        body.isActive ? 1 : 0,
      );

      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: before
          ? "shipping.pincode_updated"
          : "shipping.pincode_created",
        entityType: "serviceable_pincode",
        entityId: pincode,
        before,
        after: body,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { saved: true, pincode };
    },
  );

  app.delete(
    "/api/v1/admin/shipping/pincodes/:pincode",
    { preHandler: requirePermission("settings:manage") },
    async (req) => {
      const { pincode } = z
        .object({ pincode: z.string().regex(/^\d{6}$/) })
        .parse(req.params);
      const before = await db.get(
        `SELECT * FROM serviceable_pincodes WHERE pincode = ?`,
        pincode,
      );
      if (!before) throw Errors.notFound("PIN code not found");
      await db.run(
        `DELETE FROM serviceable_pincodes WHERE pincode = ?`,
        pincode,
      );
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "shipping.pincode_deleted",
        entityType: "serviceable_pincode",
        entityId: pincode,
        before,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { deleted: true };
    },
  );

  // System health, jobs, failed outbox/webhooks, backups (Owner only)
  app.get(
    "/api/v1/admin/system",
    { preHandler: requirePermission("settings:manage") },
    async () => {
      const jobs = await db.all(
        `SELECT * FROM job_locks ORDER BY job_name ASC`,
      );
      const failedOutbox = await db.all(
        `SELECT * FROM outbox WHERE status = 'failed' ORDER BY created_at DESC LIMIT 25`,
      );
      const failedWebhooks = await db.all(
        `SELECT * FROM webhook_events WHERE status = 'failed' ORDER BY received_at DESC LIMIT 25`,
      );
      return { jobs, failedOutbox, failedWebhooks };
    },
  );

  app.post(
    "/api/v1/admin/system/backups",
    { preHandler: [requirePermission("settings:manage"), requireStepUpAuth()] },
    async (req, reply) => {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const dest = path.join(app.ctx.env.BACKUP_DIR, `manual-${stamp}.db`);
      const res = await backupSqliteDatabase(db, dest, app.ctx.isRemoteTurso);
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "system.backup_created",
        entityType: "database",
        after: res,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return reply.code(201).send(res);
    },
  );
}
