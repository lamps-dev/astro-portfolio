/*
 * /api/visits
 *
 *   GET  -> current visitor count
 *   POST -> +1, returns the new count
 *
 * Storage, in order of preference:
 *   1. Upstash Redis over REST, if KV_REST_API_URL + KV_REST_API_TOKEN
 *      (what Vercel's Upstash/KV integration injects) or
 *      UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set.
 *   2. Otherwise Abacus (abacus.jasoncameron.dev), a free keyless counter.
 *
 * Only a single integer is stored: no IPs, no cookies, nothing per-visitor.
 * The browser dedupes with sessionStorage so a refresh doesn't count twice.
 */
import type { APIRoute } from 'astro';
import { fetchWithTimeout, json, serverEnv } from '../../lib/server-cache';

export const prerender = false;

const KEY = 'lamps-dev:visits';
const ABACUS = 'https://abacus.jasoncameron.dev';
const ABACUS_NS = 'lamps-dev.dev';
const ABACUS_KEY = 'visits';

export type Visits = { ok: true; count: number } | { ok: false; error: string };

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

async function count(hit: boolean): Promise<Visits> {
  const r = redis();
  try {
    if (r) {
      const res = await fetchWithTimeout(`${r.url}/${hit ? 'incr' : 'get'}/${encodeURIComponent(KEY)}`, {
        headers: { Authorization: `Bearer ${r.token}` },
      });
      if (!res.ok) return { ok: false, error: `redis ${res.status}` };
      const j: any = await res.json();
      return { ok: true, count: Number(j?.result ?? 0) };
    }
    const res = await fetchWithTimeout(`${ABACUS}/${hit ? 'hit' : 'get'}/${ABACUS_NS}/${ABACUS_KEY}`);
    // Abacus 404s a counter that has never been hit.
    if (res.status === 404) return { ok: true, count: 0 };
    if (!res.ok) return { ok: false, error: `abacus ${res.status}` };
    const j: any = await res.json();
    return { ok: true, count: Number(j?.value ?? 0) };
  } catch {
    return { ok: false, error: 'fetch failed' };
  }
}

export const GET: APIRoute = async () => json(await count(false));
export const POST: APIRoute = async () => json(await count(true));
