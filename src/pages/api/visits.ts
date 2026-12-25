/*
 * /api/visits
 *
 *   GET  -> current visitor count
 *   POST -> +1, returns the new count
 *
 * Only a single integer is stored (see src/lib/counter.ts): no IPs, no
 * cookies, nothing per-visitor. The browser dedupes with sessionStorage so a
 * refresh doesn't count twice.
 */
import type { APIRoute } from 'astro';
import { counter } from '../../lib/counter';
import { json } from '../../lib/server-cache';

export const prerender = false;

export const GET: APIRoute = async () => json(await counter('visits'));
export const POST: APIRoute = async () => json(await counter('visits', 1));
