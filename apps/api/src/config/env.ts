import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const monorepoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  API_URL: z.string().url().default("http://localhost:4000"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  TZ: z.string().default("UTC"),

  DATABASE_PATH: z.string().default("./data/stylishworld.db"),
  TURSO_DATABASE_URL: z.string().default(""),
  TURSO_AUTH_TOKEN: z.string().default(""),
  UPLOAD_DIR: z.string().default("./uploads"),
  BACKUP_DIR: z.string().default("./data/backups"),

  SESSION_SECRET: z
    .string()
    .min(16, "SESSION_SECRET must be at least 16 chars")
    .default("dev-session-secret-change-me-at-least-32-chars"),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  GOOGLE_REDIRECT_URI: z
    .string()
    .default("http://localhost:3000/api/v1/auth/google/callback"),
  OWNER_EMAIL: z.string().email().default("owner@stylishworld.in"),
  ALLOW_DEV_AUTH: z
    .string()
    .optional()
    .transform((v) => v === "true"),

  PAYMENT_PROVIDER: z.enum(["razorpay", "mock"]).default("razorpay"),
  RAZORPAY_KEY_ID: z.string().default(""),
  RAZORPAY_KEY_SECRET: z.string().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(""),

  MAIL_PROVIDER: z
    .enum(["smtp", "resend", "ses", "console"])
    .default("console"),
  MAIL_FROM: z.string().default("Stylish World <orders@thestylishworld.in>"),
  SMTP_URL: z.string().default(""),
  RESEND_API_KEY: z.string().default(""),

  STORE_STATE_CODE: z.string().length(2).default("24"),
  STORE_GSTIN: z.string().default(""),
  RESERVATION_TTL_MINUTES: z.coerce.number().int().min(1).max(120).default(15),

  SENTRY_DSN: z.string().default(""),
  NETLIFY: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(overrides?: Partial<NodeJS.ProcessEnv>): Env {
  if (!overrides && process.env.NODE_ENV !== "test") {
    const envPath = path.join(monorepoRoot, ".env");
    if (fs.existsSync(envPath)) {
      try {
        process.loadEnvFile(envPath);
      } catch {
        /* ignore if already set or unreadable */
      }
    }
  }
  const netlifyOrigin =
    process.env.URL || process.env.DEPLOY_PRIME_URL || undefined;
  const derivedDefaults: Record<string, string | undefined> =
    netlifyOrigin && process.env.NETLIFY
      ? {
          APP_URL: process.env.APP_URL || netlifyOrigin,
          API_URL: process.env.API_URL || netlifyOrigin,
          GOOGLE_REDIRECT_URI:
            process.env.GOOGLE_REDIRECT_URI ||
            `${netlifyOrigin}/api/v1/auth/google/callback`,
        }
      : {};
  const parsed = envSchema.safeParse({
    ...process.env,
    ...derivedDefaults,
    ...overrides,
  });
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === "production" && env.ALLOW_DEV_AUTH) {
    throw new Error("ALLOW_DEV_AUTH cannot be enabled in production");
  }
  const resolveFromRoot = (p: string) =>
    p === ":memory:" || path.isAbsolute(p) ? p : path.resolve(monorepoRoot, p);
  return {
    ...env,
    DATABASE_PATH: resolveFromRoot(env.DATABASE_PATH),
    UPLOAD_DIR: resolveFromRoot(env.UPLOAD_DIR),
    BACKUP_DIR: resolveFromRoot(env.BACKUP_DIR),
  };
}
