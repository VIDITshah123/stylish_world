import type { Context } from "@netlify/functions";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../apps/api/src/app.js";

let appPromise: Promise<FastifyInstance> | null = null;

async function getApp(): Promise<FastifyInstance> {
  if (!appPromise) {
    appPromise = buildApp({ skipMigrations: false }).then(async (instance) => {
      await instance.ready();
      return instance;
    });
  }
  return appPromise;
}

export default async function handler(
  req: Request,
  _context: Context,
): Promise<Response> {
  const app = await getApp();
  const parsed = new URL(req.url);

  let pathname = parsed.pathname;
  if (pathname.startsWith("/.netlify/functions/api")) {
    pathname = pathname.slice("/.netlify/functions/api".length) || "/";
  }
  const targetUrl = `${pathname}${parsed.search}`;

  const fwdHeaders: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower !== "content-length" && lower !== "connection") {
      fwdHeaders[key] = value;
    }
  });

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const payload = hasBody ? Buffer.from(await req.arrayBuffer()) : undefined;

  const injected = await app.inject({
    method: req.method as
      | "GET"
      | "POST"
      | "PUT"
      | "PATCH"
      | "DELETE"
      | "OPTIONS"
      | "HEAD",
    url: targetUrl,
    headers: fwdHeaders,
    payload,
  });

  const resHeaders = new Headers();
  for (const [key, val] of Object.entries(injected.headers)) {
    if (val === undefined) continue;
    if (Array.isArray(val)) {
      for (const item of val) {
        resHeaders.append(key, item);
      }
    } else {
      resHeaders.set(key, String(val));
    }
  }

  return new Response(new Uint8Array(injected.rawPayload), {
    status: injected.statusCode,
    headers: resHeaders,
  });
}
