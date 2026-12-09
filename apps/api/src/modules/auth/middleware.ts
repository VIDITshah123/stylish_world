import type { FastifyReply, FastifyRequest } from "fastify";
import {
  hasPermission,
  isStaffRole,
  type Permission,
  type Role,
} from "@stylish-world/shared";
import { Errors } from "../../lib/errors.js";
import { computeCsrfToken, timingSafeEqualHex } from "../../lib/ids.js";

export const SESSION_COOKIE_NAME = "sw_sid";
export const ANON_BAG_COOKIE_NAME = "sw_bag";
export const OIDC_TX_COOKIE_NAME = "sw_oidc";

export interface AuthContext {
  userId: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  phone: string | null;
  role: Role;
  status: string;
  sessionId: string;
  reauthAt: string | null;
  csrfToken: string;
}

declare module "fastify" {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}

export function getSessionDurationsMs(role: Role): {
  idleMs: number;
  absoluteMs: number;
} {
  if (isStaffRole(role)) {
    return {
      idleMs: 8 * 60 * 60 * 1000, // 8 hours (TRD §7.2)
      absoluteMs: 12 * 60 * 60 * 1000, // 12 hours
    };
  }
  return {
    idleMs: 30 * 24 * 60 * 60 * 1000, // 30 days
    absoluteMs: 90 * 24 * 60 * 60 * 1000, // 90 days
  };
}

export async function resolveAuthHook(req: FastifyRequest): Promise<void> {
  req.auth = null;
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken) return;

  const found = await req.server.ctx.authRepo.findSessionWithUser(rawToken);
  if (!found) return;

  const { session, user } = found;
  const nowMs = Date.now();
  if (
    user.status !== "active" ||
    new Date(session.expiresAt).getTime() <= nowMs ||
    new Date(session.absoluteExpiresAt).getTime() <= nowMs
  ) {
    await req.server.ctx.authRepo.deleteSessionByHash(session.id);
    return;
  }

  const role = user.role as Role;
  const { idleMs } = getSessionDurationsMs(role);
  const newExpiresAt = new Date(
    Math.min(nowMs + idleMs, new Date(session.absoluteExpiresAt).getTime()),
  ).toISOString();
  await req.server.ctx.authRepo.touchSession(session.id, newExpiresAt);

  req.auth = {
    userId: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    role,
    status: user.status,
    sessionId: session.id,
    reauthAt: session.reauthAt,
    csrfToken: computeCsrfToken(session.id, req.server.ctx.env.SESSION_SECRET),
  };
}

export function verifyCsrfIfMutating(req: FastifyRequest): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  if (req.url.startsWith("/api/v1/webhooks/")) return;

  const secFetchSite = req.headers["sec-fetch-site"];
  if (secFetchSite === "cross-site") {
    throw Errors.forbidden("Cross-site requests are not allowed");
  }

  const origin = req.headers.origin;
  if (origin) {
    const appUrl = new URL(req.server.ctx.env.APP_URL);
    const apiUrl = new URL(req.server.ctx.env.API_URL);
    const allowed = new Set<string>([appUrl.origin, apiUrl.origin]);
    if (req.server.ctx.env.NODE_ENV !== "production") {
      for (const u of [appUrl, apiUrl]) {
        if (u.hostname === "localhost" || u.hostname === "127.0.0.1") {
          allowed.add(`${u.protocol}//localhost${u.port ? `:${u.port}` : ""}`);
          allowed.add(`${u.protocol}//127.0.0.1${u.port ? `:${u.port}` : ""}`);
        }
      }
    }
    const forwardedHost = req.headers["x-forwarded-host"];
    if (typeof forwardedHost === "string" && forwardedHost) {
      const proto =
        typeof req.headers["x-forwarded-proto"] === "string" &&
        req.headers["x-forwarded-proto"]
          ? req.headers["x-forwarded-proto"]
          : "https";
      allowed.add(`${proto}://${forwardedHost}`);
    } else if (
      (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) &&
      typeof req.headers.host === "string" &&
      req.headers.host
    ) {
      allowed.add(`https://${req.headers.host}`);
    }
    if (!allowed.has(origin)) {
      throw Errors.forbidden("Untrusted request origin");
    }
  }

  if (req.auth) {
    const headerToken = req.headers["x-sw-csrf"];
    if (
      typeof headerToken !== "string" ||
      !timingSafeEqualHex(headerToken, req.auth.csrfToken)
    ) {
      throw Errors.forbidden("Missing or invalid CSRF token");
    }
  }
}

export function requireAuth() {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.auth) throw Errors.unauthenticated();
  };
}

export function requirePermission(permission: Permission) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.auth) throw Errors.unauthenticated();
    if (!hasPermission(req.auth.role, permission)) {
      throw Errors.forbidden(
        `You don't have access (${permission}). Ask the owner to change your role.`,
      );
    }
  };
}

export function requireAnyPermission(permissions: readonly Permission[]) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.auth) throw Errors.unauthenticated();
    if (!permissions.some((p) => hasPermission(req.auth!.role, p))) {
      throw Errors.forbidden("You don't have access to this resource.");
    }
  };
}

export function requireStepUpAuth(maxAgeMinutes = 10) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.auth) throw Errors.unauthenticated();
    const reauthMs = req.auth.reauthAt
      ? new Date(req.auth.reauthAt).getTime()
      : 0;
    if (!reauthMs || Date.now() - reauthMs > maxAgeMinutes * 60 * 1000) {
      throw Errors.stepUpRequired(
        "Please re-authenticate with Google to perform this action.",
      );
    }
  };
}
