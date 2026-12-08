"use client";

let cachedCsrfToken: string | null = null;

export function setClientCsrfToken(token: string | null): void {
  cachedCsrfToken = token;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly requestId?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    requestId?: string,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);

  if (options.json !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (method !== "GET" && method !== "HEAD") {
    if (!cachedCsrfToken) {
      try {
        const meRes = await fetch("/api/v1/auth/session", {
          credentials: "include",
        });
        if (meRes.ok) {
          const meData = (await meRes.json()) as { csrfToken?: string | null };
          if (meData.csrfToken) cachedCsrfToken = meData.csrfToken;
        }
      } catch {
        // Anonymous user
      }
    }
    if (cachedCsrfToken) {
      headers.set("X-SW-CSRF", cachedCsrfToken);
    }
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: "include",
    body:
      options.json !== undefined ? JSON.stringify(options.json) : options.body,
  });

  if (!res.ok) {
    let errCode = "HTTP_ERROR";
    let errMsg = "Something went wrong. Please try again.";
    let requestId: string | undefined;
    try {
      const body = (await res.json()) as {
        error?: { code?: string; message?: string; requestId?: string };
      };
      if (body.error) {
        errCode = body.error.code ?? errCode;
        errMsg = body.error.message ?? errMsg;
        requestId = body.error.requestId;
      }
    } catch {
      // ignore non-json error
    }
    throw new ApiClientError(res.status, errCode, errMsg, requestId);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
