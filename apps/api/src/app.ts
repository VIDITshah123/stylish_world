import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { ZodError } from "zod";
import { ERROR_CODES } from "@stylish-world/shared";
import { loadEnv, type Env } from "./config/env.js";
import {
  openDatabase,
  type DbClient,
  type SqlExecutor,
} from "./db/connection.js";
import { runMigrations } from "./db/migrate.js";
import {
  GoogleOidcProvider,
  type OidcProvider,
} from "./integrations/google/oidc.js";
import { createMailer, type Mailer } from "./integrations/mailer/mailer.js";
import {
  RazorpayPaymentProvider,
  type PaymentProvider,
} from "./integrations/razorpay/provider.js";
import { AppError } from "./lib/errors.js";
import { newId } from "./lib/ids.js";
import { createLogger, type Logger } from "./lib/logger.js";
import { AuditRepo } from "./modules/audit/repo.js";
import { registerAuditRoutes } from "./modules/audit/routes.js";
import {
  resolveAuthHook,
  verifyCsrfIfMutating,
} from "./modules/auth/middleware.js";
import { AuthRepo } from "./modules/auth/repo.js";
import { registerAuthRoutes } from "./modules/auth/routes.js";
import { registerCartRoutes } from "./modules/cart/routes.js";
import { registerCatalogRoutes } from "./modules/catalog/routes.js";
import { registerCheckoutRoutes } from "./modules/checkout/routes.js";
import { registerCmsRoutes } from "./modules/cms/routes.js";
import { registerCouponRoutes } from "./modules/coupons/routes.js";
import { registerFinanceRoutes } from "./modules/finance/routes.js";
import { registerInventoryRoutes } from "./modules/inventory/routes.js";
import { registerMediaRoutes } from "./modules/media/routes.js";
import {
  LocalDiskStorage,
  NetlifyBlobsStorage,
  type MediaStorage,
} from "./modules/media/storage.js";
import {
  enqueueOutboxEvent,
  registerNotificationRoutes,
} from "./modules/notifications/outbox.js";
import { registerOrderRoutes } from "./modules/orders/routes.js";
import { registerP1Routes } from "./modules/p1/routes.js";
import { registerReportRoutes } from "./modules/reports/routes.js";
import { registerReturnRoutes } from "./modules/returns/routes.js";
import { registerSettingsRoutes } from "./modules/settings/routes.js";
import { registerStaffRoutes } from "./modules/staff/routes.js";
import { registerUserRoutes } from "./modules/users/routes.js";

export interface AppContext {
  env: Env;
  sqlite: SqlExecutor;
  db: DbClient;
  isRemoteTurso: boolean;
  logger: Logger;
  authRepo: AuthRepo;
  auditRepo: AuditRepo;
  oidc: OidcProvider;
  paymentProvider: PaymentProvider;
  mailer: Mailer;
  mediaStorage: MediaStorage;
  enqueueOutbox: (
    kind: string,
    payload: Record<string, unknown>,
  ) => Promise<string>;
  closeDb: () => void;
}

declare module "fastify" {
  interface FastifyInstance {
    ctx: AppContext;
  }
}

export interface BuildAppOptions {
  envOverrides?: Partial<NodeJS.ProcessEnv>;
  oidc?: OidcProvider;
  paymentProvider?: PaymentProvider;
  mailer?: Mailer;
  skipMigrations?: boolean;
}

export async function buildApp(
  opts: BuildAppOptions = {},
): Promise<FastifyInstance> {
  const env = loadEnv(opts.envOverrides);
  const logger = createLogger(env.LOG_LEVEL);
  const dbHandle = await openDatabase(
    env.DATABASE_PATH,
    env.TURSO_DATABASE_URL,
    env.TURSO_AUTH_TOKEN,
  );

  if (!opts.skipMigrations) {
    await runMigrations(dbHandle.sqlite);
  }

  const app = Fastify({
    logger: false,
    genReqId: () => newId(),
    bodyLimit: 12 * 1024 * 1024,
  });

  const authRepo = new AuthRepo(dbHandle.sqlite);
  const auditRepo = new AuditRepo(dbHandle.sqlite);
  const mailer = opts.mailer ?? createMailer(env, logger);

  const mediaStorage: MediaStorage = env.NETLIFY
    ? new NetlifyBlobsStorage()
    : new LocalDiskStorage(env.UPLOAD_DIR);

  app.decorate("ctx", {
    env,
    sqlite: dbHandle.sqlite,
    db: dbHandle.db,
    isRemoteTurso: dbHandle.isRemoteTurso,
    logger,
    authRepo,
    auditRepo,
    oidc: opts.oidc ?? new GoogleOidcProvider(env),
    paymentProvider: opts.paymentProvider ?? new RazorpayPaymentProvider(env),
    mailer,
    mediaStorage,
    enqueueOutbox: (kind, payload) =>
      enqueueOutboxEvent(dbHandle.sqlite, kind, payload),
    closeDb: dbHandle.close,
  });

  await app.register(cookie);
  await app.register(multipart, {
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  });
  await app.register(rateLimit, {
    max: 180,
    timeWindow: "1 minute",
    skipOnError: true,
  });

  app.addHook("onRequest", async (req, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("X-Frame-Options", "DENY");
    await resolveAuthHook(req);
    verifyCsrfIfMutating(req);
  });

  app.setErrorHandler((err, req, reply) => {
    const requestId = req.id;
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
          requestId,
        },
      });
    }
    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: err.issues[0]?.message ?? "Invalid request input",
          details: { issues: err.issues },
          requestId,
        },
      });
    }
    if ((err as { statusCode?: number }).statusCode === 429) {
      return reply.code(429).send({
        error: {
          code: ERROR_CODES.RATE_LIMITED,
          message: "Too many requests. Please slow down.",
          requestId,
        },
      });
    }
    logger.error({ err, requestId }, "Unhandled error");
    return reply.code(500).send({
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: "Something went wrong on our end. Please try again.",
        requestId,
      },
    });
  });

  app.addHook("onClose", async () => {
    dbHandle.close();
  });

  // Health endpoints (TRD §8.2 & §14)
  app.get("/api/v1/healthz", async () => ({ ok: true }));
  app.get("/api/v1/readyz", async (_req, reply) => {
    try {
      const row = await dbHandle.sqlite.get<{ ok: number }>("SELECT 1 AS ok");
      return { ok: row?.ok === 1 };
    } catch {
      return reply.code(503).send({ ok: false });
    }
  });

  await registerAuthRoutes(app);
  await registerUserRoutes(app);
  await registerStaffRoutes(app);
  await registerAuditRoutes(app);
  await registerMediaRoutes(app);
  await registerCatalogRoutes(app);
  await registerInventoryRoutes(app);
  await registerCmsRoutes(app);
  await registerSettingsRoutes(app);
  await registerCouponRoutes(app);
  await registerCartRoutes(app);
  await registerCheckoutRoutes(app);
  await registerOrderRoutes(app);
  await registerReturnRoutes(app);
  await registerFinanceRoutes(app);
  await registerReportRoutes(app);
  await registerNotificationRoutes(app);
  await registerP1Routes(app);

  return app;
}
