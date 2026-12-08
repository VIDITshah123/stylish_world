import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { STAFF_ROLES, staffInviteSchema } from "@stylish-world/shared";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";
import { requirePermission, requireStepUpAuth } from "../auth/middleware.js";

export async function registerStaffRoutes(app: FastifyInstance): Promise<void> {
  const db = app.ctx.sqlite;

  app.get(
    "/api/v1/admin/staff",
    { preHandler: requirePermission("staff:manage") },
    async () => {
      const staffUsers = await db.all(
        `SELECT id, email, name, role, status, last_login_at AS lastLoginAt, created_at AS createdAt
           FROM users
          WHERE role <> 'customer'
          ORDER BY created_at DESC`,
      );
      const invites = await db.all(
        `SELECT id, email, role, invited_by AS invitedBy, status, created_at AS createdAt
           FROM staff_invites
          ORDER BY created_at DESC`,
      );
      return { staff: staffUsers, invites };
    },
  );

  app.post(
    "/api/v1/admin/staff/invite",
    { preHandler: [requirePermission("staff:manage"), requireStepUpAuth()] },
    async (req, reply) => {
      const input = staffInviteSchema.parse(req.body);
      const id = newId();

      await db.transaction(async (tx) => {
        const existingUser = await app.ctx.authRepo.findUserByEmail(
          input.email,
          tx,
        );
        if (existingUser) {
          const before = { role: existingUser.role };
          await tx.run(
            `UPDATE users SET role = ?, updated_at = ? WHERE id = ?`,
            input.role,
            new Date().toISOString(),
            existingUser.id,
          );
          await app.ctx.authRepo.deleteAllUserSessions(existingUser.id, tx);
          await app.ctx.auditRepo.insert(
            {
              actorId: req.auth!.userId,
              action: "staff.role_assigned",
              entityType: "user",
              entityId: existingUser.id,
              before,
              after: { role: input.role },
              ip: req.ip,
              userAgent: req.headers["user-agent"] ?? null,
            },
            tx,
          );
        } else {
          await tx.run(
            `INSERT INTO staff_invites (id, email, role, invited_by, status) VALUES (?, ?, ?, ?, 'pending')`,
            id,
            input.email.toLowerCase(),
            input.role,
            req.auth!.userId,
          );
          await app.ctx.auditRepo.insert(
            {
              actorId: req.auth!.userId,
              action: "staff.invited",
              entityType: "staff_invite",
              entityId: id,
              after: { email: input.email, role: input.role },
              ip: req.ip,
              userAgent: req.headers["user-agent"] ?? null,
            },
            tx,
          );
        }
      });

      await app.ctx.enqueueOutbox("staff_invite", {
        email: input.email,
        role: input.role,
        invitedBy: req.auth!.name ?? req.auth!.email,
      });

      return reply.code(201).send({ ok: true, id });
    },
  );

  app.patch(
    "/api/v1/admin/staff/:userId",
    { preHandler: [requirePermission("staff:manage"), requireStepUpAuth()] },
    async (req) => {
      const { userId } = z
        .object({ userId: z.string().min(1) })
        .parse(req.params);
      const body = z
        .object({
          role: z.enum([...STAFF_ROLES, "customer"]).optional(),
          status: z.enum(["active", "blocked"]).optional(),
        })
        .strict()
        .parse(req.body);

      if (
        userId === req.auth!.userId &&
        (body.status === "blocked" || (body.role && body.role !== "owner"))
      ) {
        throw Errors.businessRule(
          "You cannot demote or block your own owner account",
        );
      }

      const target = await app.ctx.authRepo.findUserById(userId);
      if (!target) throw Errors.notFound("Staff member not found");

      const before = { role: target.role, status: target.status };
      await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE users
              SET role = COALESCE(?, role),
                  status = COALESCE(?, status),
                  updated_at = ?
            WHERE id = ?`,
          body.role ?? null,
          body.status ?? null,
          new Date().toISOString(),
          userId,
        );
        await app.ctx.authRepo.deleteAllUserSessions(userId, tx);
        await app.ctx.auditRepo.insert(
          {
            actorId: req.auth!.userId,
            action: "staff.updated",
            entityType: "user",
            entityId: userId,
            before,
            after: body,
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
    "/api/v1/admin/staff/invites/:id",
    { preHandler: [requirePermission("staff:manage"), requireStepUpAuth()] },
    async (req) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
      const res = await db.run(
        `UPDATE staff_invites SET status = 'revoked' WHERE id = ?`,
        id,
      );
      if (res.changes === 0) throw Errors.notFound("Invite not found");
      await app.ctx.auditRepo.insert({
        actorId: req.auth!.userId,
        action: "staff.invite_revoked",
        entityType: "staff_invite",
        entityId: id,
        ip: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
      return { revoked: true };
    },
  );
}
