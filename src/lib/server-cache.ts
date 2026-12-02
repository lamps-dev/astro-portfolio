/*
 * Tiny in-memory TTL cache for the /api proxy routes.
 *
 * Lives per serverless instance, so it's a throttle rather than a source of
 * truth: it keeps upstream APIs from getting hammered when a few people have
 * /now open at once. Failures are cached for a shorter time so a blip
 * recovers quickly without retrying on every single poll.
 */

type Entry = { value: unknown; expires: number };
const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

export async function cached<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  errorTtlMs = Math.min(ttlMs, 15_000),
  isError: (v: T) => boolean = (v: any) => v?.ok === false,
): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;

  // Collapse concurrent misses into one upstream request.
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const p = load()
    .then((value) => {
      store.set(key, { value, expires: Date.now() + (isError(value) ? errorTtlMs : ttlMs) });
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Server env lookup: Vercel runtime first, then `astro dev`'s .env. */
export function serverEnv(name: string): string | null {
  const v = process.env[name] ?? (import.meta.env as Record<string, string | undefined>)[name];
  return typeof v === 'string' && v.length > 0 ? v : null;
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/**
 * fetch with a timeout so a hung upstream never eats the function's budget.
 * The deadline covers the body too: it's buffered before the timer clears
 * (these APIs return a few hundred bytes), so a server that sends headers
 * and then stalls can't hang the caller's `res.json()` / `res.text()`.
 */
export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 6000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const nullBody = [101, 204, 205, 304].includes(res.status);
    const body = nullBody ? null : await res.arrayBuffer();
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  } finally {
    clearTimeout(timer);
  }
}
