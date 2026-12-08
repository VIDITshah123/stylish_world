import crypto from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import type { Role } from "@stylish-world/shared";
import type { OidcClaims } from "../../integrations/google/oidc.js";
import { Errors } from "../../lib/errors.js";
import {
  generateOpaqueToken,
  hmacSha256Hex,
  sha256Hex,
  timingSafeEqualHex,
} from "../../lib/ids.js";
import {
  ANON_BAG_COOKIE_NAME,
  getSessionDurationsMs,
  OIDC_TX_COOKIE_NAME,
  requireAuth,
  SESSION_COOKIE_NAME,
} from "./middleware.js";

interface OidcCookiePayload {
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
  exp: number;
}

export function sanitizeReturnTo(raw: string | undefined): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return "/";
  }
  return trimmed;
}

function signOidcStateCookie(
  payload: OidcCookiePayload,
  secret: string,
): string {
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = hmacSha256Hex(secret, b64);
  return `${b64}.${sig}`;
}

function verifyOidcStateCookie(
  rawCookie: string | undefined,
  secret: string,
): OidcCookiePayload | null {
  if (!rawCookie) return null;
  const dot = rawCookie.indexOf(".");
  if (dot <= 0) return null;
  const b64 = rawCookie.slice(0, dot);
  const sig = rawCookie.slice(dot + 1);
  const expected = hmacSha256Hex(secret, b64);
  if (!timingSafeEqualHex(sig, expected)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(b64, "base64url").toString("utf8"),
    ) as OidcCookiePayload;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setSessionCookie(
  reply: FastifyReply,
  rawToken: string,
  isProd: boolean,
  maxAgeSeconds: number,
): void {
  reply.setCookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export async function completeOidcLogin(
  app: FastifyInstance,
  claims: OidcClaims,
  meta: {
    anonBagToken?: string;
    ip: string | null;
    userAgent: string | null;
    existingSessionHashToRotate?: string;
  },
): Promise<{
  userId: string;
  role: Role;
  rawSessionToken: string;
  maxAgeSeconds: number;
}> {
  if (!claims.emailVerified || !claims.email) {
    throw Errors.forbidden(
      "Your Google account email must be verified to sign in.",
    );
  }

  const normalizedEmail = claims.email.toLowerCase();
  const isOwnerEmail =
    normalizedEmail === app.ctx.env.OWNER_EMAIL.toLowerCase();

  let userId = "";
  let finalRole: Role = "customer";

  await app.ctx.sqlite.transaction(async (tx) => {
    let user = await app.ctx.authRepo.findUserByGoogleSub(claims.sub, tx);
    if (!user) {
      user = await app.ctx.authRepo.findUserByEmail(normalizedEmail, tx);
    }

    if (user && user.status !== "active") {
      await app.ctx.authRepo.deleteAllUserSessions(user.id, tx);
      throw Errors.forbidden("This account can't be used. Contact support.");
    }

    const pendingInvite = await app.ctx.authRepo.findPendingStaffInvite(
      normalizedEmail,
      tx,
    );
    let assignedRole: Role = user ? (user.role as Role) : "customer";

    if (isOwnerEmail) {
      assignedRole = "owner";
    } else if (pendingInvite) {
      assignedRole = pendingInvite.role as Role;
    }

    if (!user) {
      const created = await app.ctx.authRepo.createUser(
        {
          googleSub: claims.sub,
          email: normalizedEmail,
          name: claims.name,
          avatarUrl: claims.picture,
          role: assignedRole,
        },
        tx,
      );
      userId = created.id;
      finalRole = created.role as Role;
    } else {
      await app.ctx.authRepo.updateUserLogin(
        user.id,
        {
          googleSub: claims.sub,
          email: normalizedEmail,
          name: claims.name ?? user.name,
          avatarUrl: claims.picture ?? user.avatarUrl,
          role: assignedRole,
        },
        tx,
      );
      userId = user.id;
      finalRole = assignedRole;
    }

    if (pendingInvite) {
      await app.ctx.authRepo.markInviteAccepted(pendingInvite.id, tx);
      await app.ctx.auditRepo.insert(
        {
          actorId: userId,
          action: "staff.invite_accepted",
          entityType: "staff_invite",
          entityId: pendingInvite.id,
          after: { role: pendingInvite.role, email: normalizedEmail },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        tx,
      );
    }

    if (meta.existingSessionHashToRotate) {
      await app.ctx.authRepo.deleteSessionByHash(
        meta.existingSessionHashToRotate,
        tx,
      );
    }

    if (meta.anonBagToken) {
      await app.ctx.authRepo.mergeAnonCartToUser(
        sha256Hex(meta.anonBagToken),
        userId,
        tx,
      );
    }
  });

  const rawSessionToken = generateOpaqueToken(32);
  const { idleMs, absoluteMs } = getSessionDurationsMs(finalRole);
  const nowMs = Date.now();
  const expiresAt = new Date(nowMs + idleMs).toISOString();
  const absoluteExpiresAt = new Date(nowMs + absoluteMs).toISOString();

  await app.ctx.authRepo.createSession({
    rawToken: rawSessionToken,
    userId,
    expiresAt,
    absoluteExpiresAt,
    ip: meta.ip,
    userAgent: meta.userAgent,
    reauthAt: new Date(nowMs).toISOString(),
  });

  return {
    userId,
    role: finalRole,
    rawSessionToken,
    maxAgeSeconds: Math.floor(absoluteMs / 1000),
  };
}

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  const isProd = app.ctx.env.NODE_ENV === "production";

  app.get("/api/v1/auth/config", async () => ({
    googleEnabled: Boolean(app.ctx.env.GOOGLE_CLIENT_ID),
    devAuthEnabled: app.ctx.env.ALLOW_DEV_AUTH && !isProd,
  }));

  app.get("/api/v1/auth/session", async (req) => {
    if (!req.auth) {
      return { user: null, csrfToken: null };
    }
    return {
      user: {
        id: req.auth.userId,
        email: req.auth.email,
        name: req.auth.name,
        avatarUrl: req.auth.avatarUrl,
        phone: req.auth.phone,
        role: req.auth.role,
      },
      csrfToken: req.auth.csrfToken,
    };
  });

  app.get("/api/v1/auth/google/start", async (req, reply) => {
    const q = z
      .object({
        returnTo: z.string().optional(),
        reauth: z.string().optional(),
      })
      .parse(req.query);

    const returnTo = sanitizeReturnTo(q.returnTo);
    const promptLogin = q.reauth === "1" || q.reauth === "true";

    if (
      !app.ctx.env.GOOGLE_CLIENT_ID &&
      app.ctx.env.ALLOW_DEV_AUTH &&
      !isProd
    ) {
      // Dev mode when Google Client ID is blank: redirect directly to dev sign-in selector or auto-login if requested
      return reply.redirect(
        `${app.ctx.env.APP_URL}/sign-in?returnTo=${encodeURIComponent(returnTo)}&dev=1`,
      );
    }

    const authReq = await app.ctx.oidc.createAuthRequest({ promptLogin });
    const signed = signOidcStateCookie(
      {
        state: authReq.state,
        nonce: authReq.nonce,
        codeVerifier: authReq.codeVerifier,
        returnTo,
        exp: Date.now() + 10 * 60 * 1000,
      },
      app.ctx.env.SESSION_SECRET,
    );

    reply.setCookie(OIDC_TX_COOKIE_NAME, signed, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    });

    return reply.redirect(authReq.authorizationUrl);
  });

  app.get("/api/v1/auth/google/callback", async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const txPayload = verifyOidcStateCookie(
      req.cookies?.[OIDC_TX_COOKIE_NAME],
      app.ctx.env.SESSION_SECRET,
    );
    reply.clearCookie(OIDC_TX_COOKIE_NAME, { path: "/" });

    if (q.error === "access_denied") {
      const target = txPayload ? sanitizeReturnTo(txPayload.returnTo) : "/";
      return reply.redirect(
        `${app.ctx.env.APP_URL}${target}?authError=cancelled`,
      );
    }

    if (!txPayload) {
      throw Errors.unauthenticated(
        "Sign-in session expired. Please try again.",
      );
    }

    const callbackUrl = new URL(
      `${app.ctx.env.APP_URL}${req.url.startsWith("/") ? req.url : `/${req.url}`}`,
    );
    const claims = await app.ctx.oidc.exchangeCallback({
      callbackUrl,
      expectedState: txPayload.state,
      expectedNonce: txPayload.nonce,
      codeVerifier: txPayload.codeVerifier,
    });

    const existingSid = req.cookies?.[SESSION_COOKIE_NAME];
    const result = await completeOidcLogin(app, claims, {
      anonBagToken: req.cookies?.[ANON_BAG_COOKIE_NAME],
      ip: req.ip,
      userAgent: req.headers["user-agent"] ?? null,
      existingSessionHashToRotate: existingSid
        ? sha256Hex(existingSid)
        : undefined,
    });

    setSessionCookie(
      reply,
      result.rawSessionToken,
      isProd,
      result.maxAgeSeconds,
    );
    if (req.cookies?.[ANON_BAG_COOKIE_NAME]) {
      reply.clearCookie(ANON_BAG_COOKIE_NAME, { path: "/" });
    }

    return reply.redirect(`${app.ctx.env.APP_URL}${txPayload.returnTo}`);
  });

  // Development & automated E2E test Google OIDC mock sign-in (strictly disabled in production)
  if (app.ctx.env.ALLOW_DEV_AUTH && !isProd) {
    app.post("/api/v1/auth/dev-login", async (req, reply) => {
      const body = z
        .object({
          email: z.string().email(),
          name: z.string().min(1).max(100).optional(),
          emailVerified: z.boolean().default(true),
          sub: z.string().optional(),
        })
        .strict()
        .parse(req.body);

      const sub =
        body.sub ??
        `dev-${crypto.createHash("sha256").update(body.email.toLowerCase()).digest("hex").slice(0, 16)}`;

      const existingSid = req.cookies?.[SESSION_COOKIE_NAME];
      const result = await completeOidcLogin(
        app,
        {
          sub,
          email: body.email,
          emailVerified: body.emailVerified,
          name: body.name ?? body.email.split("@")[0] ?? "User",
          picture: null,
        },
        {
          anonBagToken: req.cookies?.[ANON_BAG_COOKIE_NAME],
          ip: req.ip,
          userAgent: req.headers["user-agent"] ?? null,
          existingSessionHashToRotate: existingSid
            ? sha256Hex(existingSid)
            : undefined,
        },
      );

      setSessionCookie(
        reply,
        result.rawSessionToken,
        false,
        result.maxAgeSeconds,
      );
      if (req.cookies?.[ANON_BAG_COOKIE_NAME]) {
        reply.clearCookie(ANON_BAG_COOKIE_NAME, { path: "/" });
      }
      return { ok: true, userId: result.userId, role: result.role };
    });
  }

  app.post(
    "/api/v1/auth/logout",
    { preHandler: requireAuth() },
    async (req, reply) => {
      await app.ctx.authRepo.deleteSessionByHash(req.auth!.sessionId);
      reply.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
      return { ok: true };
    },
  );

  app.post(
    "/api/v1/auth/logout-all",
    { preHandler: requireAuth() },
    async (req, reply) => {
      await app.ctx.authRepo.deleteAllUserSessions(req.auth!.userId);
      reply.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
      return { ok: true };
    },
  );
}
