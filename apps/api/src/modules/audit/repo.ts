import type { SqlExecutor } from "../../db/connection.js";
import { newId } from "../../lib/ids.js";

export interface AuditWriteInput {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
  userAgent?: string | null;
}

export class AuditRepo {
  constructor(private readonly sqlite: SqlExecutor) {}

  async insert(entry: AuditWriteInput, tx?: SqlExecutor): Promise<void> {
    const db = tx ?? this.sqlite;
    await db.run(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, before, after, ip, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(),
      entry.actorId,
      entry.action,
      entry.entityType,
      entry.entityId ?? null,
      entry.before !== undefined ? JSON.stringify(entry.before) : null,
      entry.after !== undefined ? JSON.stringify(entry.after) : null,
      entry.ip ?? null,
      entry.userAgent ?? null,
    );
  }

  async list(limit = 50, entityType?: string) {
    if (entityType) {
      return this.sqlite.all(
        `SELECT id, actor_id AS actorId, action, entity_type AS entityType, entity_id AS entityId,
                before, after, ip, user_agent AS userAgent, created_at AS createdAt
           FROM audit_logs
          WHERE entity_type = ?
          ORDER BY created_at DESC
          LIMIT ?`,
        entityType,
        limit,
      );
    }
    return this.sqlite.all(
      `SELECT id, actor_id AS actorId, action, entity_type AS entityType, entity_id AS entityId,
              before, after, ip, user_agent AS userAgent, created_at AS createdAt
         FROM audit_logs
        ORDER BY created_at DESC
        LIMIT ?`,
      limit,
    );
  }
}
