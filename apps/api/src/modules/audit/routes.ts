import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AuditRepo } from "./repo.js";
import { requirePermission } from "../auth/middleware.js";

export async function registerAuditRoutes(app: FastifyInstance): Promise<void> {
  const repo = new AuditRepo(app.ctx.sqlite);

  app.get(
    "/api/v1/admin/audit-logs",
    { preHandler: requirePermission("audit:read") },
    async (req) => {
      const q = z
        .object({
          limit: z.coerce.number().int().min(1).max(200).default(50),
          entityType: z.string().optional(),
        })
        .parse(req.query);
      return { items: await repo.list(q.limit, q.entityType) };
    },
  );
}
