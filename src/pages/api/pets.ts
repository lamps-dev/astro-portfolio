/*
 * /api/pets: how many times Salma has been petted.
 *
 *   GET             -> current count
 *   POST {"pets":n} -> +n (1 to 10), returns the new count
 *
 * The browser saves up clicks and sends them in batches. Only the total is
 * stored. IPs are held in memory to stop someone from scripting a billion
 * pets, and never written anywhere. They're dropped by the first pet after
 * their window ends, or with the instance (a timer wouldn't fire while Vercel
 * has it frozen). privacy.md promises the latter at the latest.
 */
import type { APIRoute } from 'astro';
import { counter } from '../../lib/counter';
import { cached, json } from '../../lib/server-cache';

export const prerender = false;

const MAX_PER_REQUEST = 10;
// The button tops out around 40 pets per 10s, so this leaves some slack.
const WINDOW_MS = 10_000;
const MAX_PER_WINDOW = 60;

// Per serverless instance, so it slows abuse down rather than ruling it out.
const recent = new Map<string, { pets: number; resets: number }>();

function allowed(ip: string, pets: number): boolean {
  const now = Date.now();
  for (const [key, entry] of recent) if (entry.resets <= now) recent.delete(key);
  const entry = recent.get(ip) ?? { pets: 0, resets: now + WINDOW_MS };
  if (entry.pets + pets > MAX_PER_WINDOW) return false;
  entry.pets += pets;
  recent.set(ip, entry);
  return true;
}

export const GET: APIRoute = async () => json(await cached('pets', 5_000, () => counter('salma-pets')));

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const body = await request.json().catch(() => null);
  const pets = body?.pets;
  if (!Number.isInteger(pets) || pets < 1 || pets > MAX_PER_REQUEST) {
    return json({ ok: false, error: `pets must be 1 to ${MAX_PER_REQUEST}` }, 400);
  }
  if (!allowed(clientAddress, pets)) return json({ ok: false, error: 'too many pets' }, 429);
  return json(await counter('salma-pets', pets));
};
