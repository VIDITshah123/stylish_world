import type { Role } from "@stylish-world/shared";
import type { SqlExecutor } from "../../db/connection.js";
import { newId, sha256Hex } from "../../lib/ids.js";

export interface UserRow {
  id: string;
  googleSub: string | null;
  email: string;
  emailVerified: number;
  name: string | null;
  avatarUrl: string | null;
  phone: string | null;
  role: string;
  status: string;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRow {
  id: string;
  userId: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  absoluteExpiresAt: string;
  ip: string | null;
  userAgent: string | null;
  reauthAt: string | null;
}

const USER_SELECT = `SELECT id, google_sub AS googleSub, email, email_verified AS emailVerified, name, avatar_url AS avatarUrl,
                            phone, role, status, last_login_at AS lastLoginAt, created_at AS createdAt, updated_at AS updatedAt
                       FROM users`;

export class AuthRepo {
  constructor(private readonly sqlite: SqlExecutor) {}

  async findUserByGoogleSub(sub: string, tx?: SqlExecutor) {
    return (tx ?? this.sqlite).get<UserRow>(
      `${USER_SELECT} WHERE google_sub = ?`,
      sub,
    );
  }

  async findUserByEmail(email: string, tx?: SqlExecutor) {
    return (tx ?? this.sqlite).get<UserRow>(
      `${USER_SELECT} WHERE email = ?`,
      email.toLowerCase(),
    );
  }

  async findUserById(id: string, tx?: SqlExecutor) {
    return (tx ?? this.sqlite).get<UserRow>(`${USER_SELECT} WHERE id = ?`, id);
  }

  async createUser(
    input: {
      googleSub: string;
      email: string;
      name: string | null;
      avatarUrl: string | null;
      role: Role;
    },
    tx?: SqlExecutor,
  ): Promise<UserRow> {
    const db = tx ?? this.sqlite;
    const id = newId();
    const now = new Date().toISOString();
    await db.run(
      `INSERT INTO users (id, google_sub, email, email_verified, name, avatar_url, role, status, created_at, updated_at, last_login_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, 'active', ?, ?, ?)`,
      id,
      input.googleSub,
      input.email.toLowerCase(),
      input.name,
      input.avatarUrl,
      input.role,
      now,
      now,
      now,
    );
    const created = await this.findUserById(id, db);
    if (!created) throw new Error("Failed to read created user");
    return created;
  }

  async updateUserLogin(
    id: string,
    patch: {
      email?: string;
      name?: string | null;
      avatarUrl?: string | null;
      role?: Role;
      googleSub?: string;
    },
    tx?: SqlExecutor,
  ) {
    const now = new Date().toISOString();
    await (tx ?? this.sqlite).run(
      `UPDATE users
          SET email = COALESCE(?, email),
              name = COALESCE(?, name),
              avatar_url = COALESCE(?, avatar_url),
              role = COALESCE(?, role),
              google_sub = COALESCE(?, google_sub),
              last_login_at = ?,
              updated_at = ?
        WHERE id = ?`,
      patch.email ?? null,
      patch.name === undefined ? null : patch.name,
      patch.avatarUrl === undefined ? null : patch.avatarUrl,
      patch.role ?? null,
      patch.googleSub ?? null,
      now,
      now,
      id,
    );
  }

  async findPendingStaffInvite(email: string, tx?: SqlExecutor) {
    return (tx ?? this.sqlite).get<{
      id: string;
      email: string;
      role: string;
      invitedBy: string | null;
      status: string;
      createdAt: string;
    }>(
      `SELECT id, email, role, invited_by AS invitedBy, status, created_at AS createdAt
         FROM staff_invites
        WHERE email = ? AND status = 'pending'`,
      email.toLowerCase(),
    );
  }

  async markInviteAccepted(inviteId: string, tx?: SqlExecutor) {
    await (tx ?? this.sqlite).run(
      `UPDATE staff_invites SET status = 'accepted' WHERE id = ?`,
      inviteId,
    );
  }

  async createSession(
    input: {
      rawToken: string;
      userId: string;
      expiresAt: string;
      absoluteExpiresAt: string;
      ip: string | null;
      userAgent: string | null;
      reauthAt: string;
    },
    tx?: SqlExecutor,
  ) {
    const id = sha256Hex(input.rawToken);
    const now = new Date().toISOString();
    await (tx ?? this.sqlite).run(
      `INSERT INTO sessions (id, user_id, created_at, last_seen_at, expires_at, absolute_expires_at, ip, user_agent, reauth_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.userId,
      now,
      now,
      input.expiresAt,
      input.absoluteExpiresAt,
      input.ip,
      input.userAgent,
      input.reauthAt,
    );
    return id;
  }

  async findSessionWithUser(rawToken: string) {
    const id = sha256Hex(rawToken);
    const sess = await this.sqlite.get<SessionRow>(
      `SELECT id, user_id AS userId, created_at AS createdAt, last_seen_at AS lastSeenAt,
              expires_at AS expiresAt, absolute_expires_at AS absoluteExpiresAt, ip, user_agent AS userAgent, reauth_at AS reauthAt
         FROM sessions
        WHERE id = ?`,
      id,
    );
    if (!sess) return null;
    const user = await this.findUserById(sess.userId);
    if (!user) return null;
    return { session: sess, user };
  }

  async touchSession(sessionId: string, newExpiresAt: string) {
    await this.sqlite.run(
      `UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?`,
      new Date().toISOString(),
      newExpiresAt,
      sessionId,
    );
  }

  async deleteSessionByHash(sessionId: string, tx?: SqlExecutor) {
    await (tx ?? this.sqlite).run(
      `DELETE FROM sessions WHERE id = ?`,
      sessionId,
    );
  }

  async deleteAllUserSessions(userId: string, tx?: SqlExecutor) {
    await (tx ?? this.sqlite).run(
      `DELETE FROM sessions WHERE user_id = ?`,
      userId,
    );
  }

  async deleteExpiredSessions(nowIso: string) {
    const res = await this.sqlite.run(
      `DELETE FROM sessions WHERE expires_at < ?`,
      nowIso,
    );
    return res.changes;
  }

  async mergeAnonCartToUser(
    anonTokenHash: string,
    userId: string,
    tx?: SqlExecutor,
  ): Promise<void> {
    const db = tx ?? this.sqlite;
    const anonCart = await db.get<{
      id: string;
      coupon_code: string | null;
    }>(
      `SELECT id, coupon_code FROM carts WHERE anon_token_hash = ?`,
      anonTokenHash,
    );
    if (!anonCart) return;

    const userCart = await db.get<{
      id: string;
      coupon_code: string | null;
    }>(`SELECT id, coupon_code FROM carts WHERE user_id = ?`, userId);
    if (!userCart) {
      await db.run(
        `UPDATE carts SET user_id = ?, anon_token_hash = NULL, updated_at = ? WHERE id = ?`,
        userId,
        new Date().toISOString(),
        anonCart.id,
      );
      return;
    }

    const anonItems = await db.all<{ variant_id: string; qty: number }>(
      `SELECT variant_id, qty FROM cart_items WHERE cart_id = ?`,
      anonCart.id,
    );

    for (const item of anonItems) {
      const existing = await db.get<{ id: string; qty: number }>(
        `SELECT id, qty FROM cart_items WHERE cart_id = ? AND variant_id = ?`,
        userCart.id,
        item.variant_id,
      );
      if (existing) {
        const mergedQty = Math.min(20, existing.qty + item.qty);
        await db.run(
          `UPDATE cart_items SET qty = ? WHERE id = ?`,
          mergedQty,
          existing.id,
        );
      } else {
        await db.run(
          `INSERT INTO cart_items (id, cart_id, variant_id, qty) VALUES (?, ?, ?, ?)`,
          newId(),
          userCart.id,
          item.variant_id,
          item.qty,
        );
      }
    }

    if (!userCart.coupon_code && anonCart.coupon_code) {
      await db.run(
        `UPDATE carts SET coupon_code = ?, updated_at = ? WHERE id = ?`,
        anonCart.coupon_code,
        new Date().toISOString(),
        userCart.id,
      );
    }

    await db.run(`DELETE FROM carts WHERE id = ?`, anonCart.id);
  }

  async listAddresses(userId: string) {
    return this.sqlite.all(
      `SELECT id, user_id AS userId, label, full_name AS fullName, phone, line1, line2, city, state_code AS stateCode, pincode, is_default AS isDefault, created_at AS createdAt
         FROM addresses
        WHERE user_id = ?`,
      userId,
    );
  }
}
