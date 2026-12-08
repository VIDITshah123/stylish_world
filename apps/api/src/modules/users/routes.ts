import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { addressInputSchema, indianPhoneSchema } from "@stylish-world/shared";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import { requireAuth } from "../auth/middleware.js";

export async function registerUserRoutes(app: FastifyInstance): Promise<void> {
  const db = app.ctx.sqlite;

  app.get("/api/v1/me", { preHandler: requireAuth() }, async (req) => {
    const auth = req.auth!;
    return {
      user: {
        id: auth.userId,
        email: auth.email,
        name: auth.name,
        avatarUrl: auth.avatarUrl,
        phone: auth.phone,
        role: auth.role,
      },
      csrfToken: auth.csrfToken,
    };
  });

  app.patch("/api/v1/me", { preHandler: requireAuth() }, async (req) => {
    const body = z
      .object({
        name: z.string().trim().min(1).max(100).optional(),
        phone: indianPhoneSchema.optional(),
      })
      .strict()
      .parse(req.body);

    await db.run(
      `UPDATE users
          SET name = COALESCE(?, name),
              phone = COALESCE(?, phone),
              updated_at = ?
        WHERE id = ?`,
      body.name ?? null,
      body.phone ?? null,
      new Date().toISOString(),
      req.auth!.userId,
    );

    const updated = (await app.ctx.authRepo.findUserById(req.auth!.userId))!;
    return {
      user: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        avatarUrl: updated.avatarUrl,
        phone: updated.phone,
        role: updated.role,
      },
    };
  });

  app.get(
    "/api/v1/me/addresses",
    { preHandler: requireAuth() },
    async (req) => {
      const rows = await db.all(
        `SELECT * FROM addresses WHERE user_id = ?`,
        req.auth!.userId,
      );
      return { items: rows };
    },
  );

  app.post(
    "/api/v1/me/addresses",
    { preHandler: requireAuth() },
    async (req, reply) => {
      const input = addressInputSchema.parse(req.body);
      const userId = req.auth!.userId;
      const id = newId();

      await db.transaction(async (tx) => {
        if (input.isDefault) {
          await tx.run(
            `UPDATE addresses SET is_default = 0 WHERE user_id = ?`,
            userId,
          );
        }
        await tx.run(
          `INSERT INTO addresses (id, user_id, label, full_name, phone, line1, line2, landmark, city, state_code, pincode, is_default)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          userId,
          input.label ?? null,
          input.fullName,
          input.phone,
          input.line1,
          input.line2 ?? null,
          input.landmark ?? null,
          input.city,
          input.stateCode,
          input.pincode,
          input.isDefault ? 1 : 0,
        );

        if (!req.auth!.phone) {
          await tx.run(
            `UPDATE users SET phone = ?, updated_at = ? WHERE id = ?`,
            input.phone,
            new Date().toISOString(),
            userId,
          );
        }
      });

      const created = await db.get(`SELECT * FROM addresses WHERE id = ?`, id);
      return reply.code(201).send({ address: created });
    },
  );

  app.patch(
    "/api/v1/me/addresses/:id",
    { preHandler: requireAuth() },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const input = addressInputSchema.partial().parse(req.body);
      const userId = req.auth!.userId;

      const existing = await db.get(
        `SELECT * FROM addresses WHERE id = ? AND user_id = ?`,
        id,
        userId,
      );
      if (!existing) throw Errors.notFound("Address not found");

      await db.transaction(async (tx) => {
        if (input.isDefault) {
          await tx.run(
            `UPDATE addresses SET is_default = 0 WHERE user_id = ?`,
            userId,
          );
        }
        await tx.run(
          `UPDATE addresses
              SET label = CASE WHEN ? = 1 THEN ? ELSE label END,
                  full_name = COALESCE(?, full_name),
                  phone = COALESCE(?, phone),
                  line1 = COALESCE(?, line1),
                  line2 = CASE WHEN ? = 1 THEN ? ELSE line2 END,
                  landmark = CASE WHEN ? = 1 THEN ? ELSE landmark END,
                  city = COALESCE(?, city),
                  state_code = COALESCE(?, state_code),
                  pincode = COALESCE(?, pincode),
                  is_default = COALESCE(?, is_default)
            WHERE id = ? AND user_id = ?`,
          input.label !== undefined ? 1 : 0,
          input.label ?? null,
          input.fullName ?? null,
          input.phone ?? null,
          input.line1 ?? null,
          input.line2 !== undefined ? 1 : 0,
          input.line2 ?? null,
          input.landmark !== undefined ? 1 : 0,
          input.landmark ?? null,
          input.city ?? null,
          input.stateCode ?? null,
          input.pincode ?? null,
          input.isDefault !== undefined ? (input.isDefault ? 1 : 0) : null,
          id,
          userId,
        );
      });

      return {
        address: await db.get(`SELECT * FROM addresses WHERE id = ?`, id),
      };
    },
  );

  app.delete(
    "/api/v1/me/addresses/:id",
    { preHandler: requireAuth() },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const res = await db.run(
        `DELETE FROM addresses WHERE id = ? AND user_id = ?`,
        id,
        req.auth!.userId,
      );
      if (res.changes === 0) throw Errors.notFound("Address not found");
      return { deleted: true };
    },
  );
}
