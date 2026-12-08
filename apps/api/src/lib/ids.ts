import crypto from "node:crypto";
import { ulid } from "ulid";

export function newId(): string {
  return ulid();
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function hmacSha256Hex(
  secret: string,
  payload: string | Buffer,
): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function computeCsrfToken(sessionId: string, secret: string): string {
  return hmacSha256Hex(secret, `csrf:${sessionId}`);
}
