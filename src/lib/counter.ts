/*
 * A single shared number (visits, pets) that survives cold starts.
 *
 * Storage, in order of preference:
 *   1. Upstash Redis over REST, if KV_REST_API_URL + KV_REST_API_TOKEN
 *      (what Vercel's Upstash/KV integration injects) or
 *      UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set.
 *   2. Otherwise Abacus (abacus.jasoncameron.dev), a free keyless counter.
 */
import { fetchWithTimeout, serverEnv } from './server-cache';

const ABACUS = 'https://abacus.jasoncameron.dev';
const ABACUS_NS = 'lamps-dev.dev';

export type Count = { ok: true; count: number } | { ok: false; error: string };

function redis() {
  // Take a complete URL/token pair, never mix the two naming schemes.
  for (const [u, t] of [
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
  ]) {
    const url = serverEnv(u);
    const token = serverEnv(t);
    if (url && token) return { url: url.replace(/\/$/, ''), token };
  }
  return null;
}

async function abacus(action: 'get' | 'hit', name: string): Promise<Count> {
  const res = await fetchWithTimeout(`${ABACUS}/${action}/${ABACUS_NS}/${name}`);
  // Abacus 404s a counter that has never been hit.
  if (res.status === 404) return { ok: true, count: 0 };
  if (!res.ok) return { ok: false, error: `abacus ${res.status}` };
  const j: any = await res.json();
  return { ok: true, count: Number(j?.value ?? 0) };
}

/** Read the counter called `name`, adding `add` to it first. */
export async function counter(name: string, add = 0): Promise<Count> {
  const r = redis();
  try {
    if (r) {
      const key = encodeURIComponent(`lamps-dev:${name}`);
      const res = await fetchWithTimeout(`${r.url}/${add > 0 ? `incrby/${key}/${add}` : `get/${key}`}`, {
        headers: { Authorization: `Bearer ${r.token}` },
      });
      if (!res.ok) return { ok: false, error: `redis ${res.status}` };
      const j: any = await res.json();
      return { ok: true, count: Number(j?.result ?? 0) };
    }
    if (add <= 0) return await abacus('get', name);
    // Abacus can only go up by one per request. If some fail, the count is
    // still the real total, so it's worth returning.
    const hits = await Promise.all(Array.from({ length: add }, () => abacus('hit', name)));
    const counts = hits.flatMap((h) => (h.ok ? [h.count] : []));
    return counts.length ? { ok: true, count: Math.max(...counts) } : hits[0];
  } catch {
    return { ok: false, error: 'fetch failed' };
  }
}
