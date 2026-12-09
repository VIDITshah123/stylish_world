import { cookies, headers } from "next/headers";

async function resolveApiBase(): Promise<string> {
  if (process.env.API_URL) return process.env.API_URL;
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") || h.get("host");
    if (
      host &&
      (process.env.NETLIFY ||
        process.env.AWS_LAMBDA_FUNCTION_NAME ||
        process.env.URL ||
        process.env.DEPLOY_PRIME_URL ||
        (!host.startsWith("localhost") && !host.startsWith("127.0.0.1")))
    ) {
      const proto = h.get("x-forwarded-proto") || "https";
      return `${proto}://${host}`;
    }
  } catch {
    // ignore outside request lifecycle (e.g. build-time)
  }
  if (process.env.URL) return process.env.URL;
  if (process.env.DEPLOY_PRIME_URL) return process.env.DEPLOY_PRIME_URL;
  return "http://127.0.0.1:4000";
}

export async function serverApiGet<T>(
  path: string,
  opts: {
    forwardCookies?: boolean;
    tags?: string[];
    revalidate?: number | false;
  } = {},
): Promise<T> {
  const reqHeaders: Record<string, string> = {};
  if (opts.forwardCookies) {
    const cookieStore = await cookies();
    const raw = cookieStore
      .getAll()
      .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
      .join("; ");
    if (raw) reqHeaders.cookie = raw;
  }

  const base = await resolveApiBase();
  const res = await fetch(`${base}${path}`, {
    headers: reqHeaders,
    ...(opts.revalidate !== undefined || opts.tags
      ? { next: { revalidate: opts.revalidate ?? 60, tags: opts.tags } }
      : { cache: "no-store" }),
  });

  if (!res.ok) {
    throw new Error(`API ${path} failed with status ${res.status}`);
  }
  return (await res.json()) as T;
}
