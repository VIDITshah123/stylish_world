import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { formatInr } from "@stylish-world/shared";
import type { SqlExecutor } from "../../db/connection.js";
import type { Mailer } from "../../integrations/mailer/mailer.js";
import { newId } from "../../lib/ids.js";
import { requireAnyPermission } from "../auth/middleware.js";

export async function enqueueOutboxEvent(
  sqlite: SqlExecutor,
  kind: string,
  payload: Record<string, unknown>,
): Promise<string> {
  const id = newId();
  await sqlite.run(
    `INSERT INTO outbox (id, kind, payload, status, attempts, next_attempt_at)
     VALUES (?, ?, ?, 'pending', 0, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
    id,
    kind,
    JSON.stringify(payload),
  );
  return id;
}

export async function createAdminNotification(
  sqlite: SqlExecutor,
  params: { kind: string; title: string; body?: string; link?: string },
): Promise<void> {
  await sqlite.run(
    `INSERT INTO admin_notifications (id, kind, title, body, link) VALUES (?, ?, ?, ?, ?)`,
    newId(),
    params.kind,
    params.title,
    params.body ?? null,
    params.link ?? null,
  );
}

function renderEmail(
  kind: string,
  payload: Record<string, unknown>,
): {
  to: string;
  subject: string;
  text: string;
  html: string;
} | null {
  const to = typeof payload.email === "string" ? payload.email : null;
  if (!to) return null;

  const orderNo = String(payload.orderNo ?? "");
  const totalStr =
    typeof payload.totalPaise === "number" ? formatInr(payload.totalPaise) : "";

  const templates: Record<string, { subject: string; body: string }> = {
    order_confirmed: {
      subject: `Order ${orderNo} confirmed — Stylish World`,
      body: `Thank you for your order ${orderNo}${totalStr ? ` (${totalStr})` : ""}. We are preparing your items for dispatch.`,
    },
    cod_awaiting_verification: {
      subject: `Verify your COD order ${orderNo} — Stylish World`,
      body: `We received your Cash on Delivery order ${orderNo}${totalStr ? ` (${totalStr})` : ""}. Our team will confirm delivery details shortly.`,
    },
    order_shipped: {
      subject: `Order ${orderNo} shipped — Stylish World`,
      body: `Your order ${orderNo} has shipped via ${String(payload.courier ?? "our courier")} (AWB: ${String(payload.awb ?? "")}).`,
    },
    order_delivered: {
      subject: `Order ${orderNo} delivered — Stylish World`,
      body: `Your order ${orderNo} has been delivered. Thank you for shopping with Stylish World.`,
    },
    order_cancelled: {
      subject: `Order ${orderNo} cancelled — Stylish World`,
      body: `Your order ${orderNo} has been cancelled. Any prepaid amount will be refunded to your original payment method.`,
    },
    return_requested: {
      subject: `Return request received for ${orderNo} — Stylish World`,
      body: `We received your return/exchange request for order ${orderNo} and will review it shortly.`,
    },
    return_decided: {
      subject: `Update on your return for ${orderNo} — Stylish World`,
      body: `Your return request for order ${orderNo} has been ${String(payload.decision ?? "updated")}.`,
    },
    refund_processed: {
      subject: `Refund issued for ${orderNo} — Stylish World`,
      body: `A refund of ${typeof payload.amountPaise === "number" ? formatInr(payload.amountPaise) : ""} for order ${orderNo} has been processed.`,
    },
    staff_invite: {
      subject: `You're invited to Stylish World Admin`,
      body: `${String(payload.invitedBy ?? "The Owner")} invited you as ${String(payload.role ?? "staff")}. Sign in with Google using this email address.`,
    },
  };

  const tpl = templates[kind] ?? {
    subject: `Stylish World notification (${kind})`,
    body: JSON.stringify(payload),
  };

  return {
    to,
    subject: tpl.subject,
    text: tpl.body,
    html: `<div style="font-family:system-ui,sans-serif;color:#2A2A2A;max-width:560px;margin:24px auto;padding:24px;border:1px solid #E4E3DF;"><h2 style="font-family:Georgia,serif;font-weight:400;color:#000;">Stylish World</h2><hr style="border:none;border-top:1px solid #000;margin:12px 0 20px;"/><p>${tpl.body}</p></div>`,
  };
}

export async function processOutboxBatch(
  sqlite: SqlExecutor,
  mailer: Mailer,
  limit = 20,
): Promise<{ sent: number; failed: number }> {
  const nowIso = new Date().toISOString();
  const pending = await sqlite.all<{
    id: string;
    kind: string;
    payload: string;
    attempts: number;
  }>(
    `SELECT id, kind, payload, attempts
       FROM outbox
      WHERE status = 'pending' AND next_attempt_at <= ?
      ORDER BY created_at ASC
      LIMIT ?`,
    nowIso,
    limit,
  );

  let sent = 0;
  let failed = 0;

  for (const row of pending) {
    try {
      const payload = JSON.parse(row.payload) as Record<string, unknown>;
      const msg = renderEmail(row.kind, payload);
      if (msg) {
        await mailer.send(msg);
      }
      await sqlite.run(
        `UPDATE outbox SET status = 'sent' WHERE id = ?`,
        row.id,
      );
      sent++;
    } catch (err) {
      const attempts = row.attempts + 1;
      const errMsg = err instanceof Error ? err.message : String(err);
      if (attempts >= 5) {
        await sqlite.run(
          `UPDATE outbox SET status = 'failed', attempts = ?, last_error = ? WHERE id = ?`,
          attempts,
          errMsg,
          row.id,
        );
        failed++;
      } else {
        const delayMs = Math.pow(2, attempts) * 15_000;
        const nextAt = new Date(Date.now() + delayMs).toISOString();
        await sqlite.run(
          `UPDATE outbox SET attempts = ?, next_attempt_at = ?, last_error = ? WHERE id = ?`,
          attempts,
          nextAt,
          errMsg,
          row.id,
        );
      }
    }
  }

  return { sent, failed };
}

export async function registerNotificationRoutes(
  app: FastifyInstance,
): Promise<void> {
  app.get(
    "/api/v1/admin/notifications",
    {
      preHandler: requireAnyPermission([
        "orders:read",
        "inventory:read",
        "returns:manage",
      ]),
    },
    async () => {
      const items = await app.ctx.sqlite.all(
        `SELECT * FROM admin_notifications ORDER BY created_at DESC LIMIT 30`,
      );
      const unread = await app.ctx.sqlite.get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM admin_notifications WHERE is_read = 0`,
      );
      return { items, unreadCount: unread?.c ?? 0 };
    },
  );

  app.post(
    "/api/v1/admin/notifications/read-all",
    {
      preHandler: requireAnyPermission([
        "orders:read",
        "inventory:read",
        "returns:manage",
      ]),
    },
    async () => {
      await app.ctx.sqlite.run(
        `UPDATE admin_notifications SET is_read = 1 WHERE is_read = 0`,
      );
      return { ok: true };
    },
  );

  app.post(
    "/api/v1/admin/notifications/:id/read",
    {
      preHandler: requireAnyPermission([
        "orders:read",
        "inventory:read",
        "returns:manage",
      ]),
    },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      await app.ctx.sqlite.run(
        `UPDATE admin_notifications SET is_read = 1 WHERE id = ?`,
        id,
      );
      return { ok: true };
    },
  );
}
