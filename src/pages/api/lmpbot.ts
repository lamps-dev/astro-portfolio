/*
 * /api/lmpbot
 *
 * Proxies LmpBot's own stats endpoint (LMPBOT_STATS_URL in consts.ts) so the
 * key never reaches the browser. LMPBOT_API_KEY should be the bot's
 * stats-only key (BOT_API_STATS_KEY on the bot side), not the main one.
 *
 *   GET <LMPBOT_STATS_URL>
 *   Authorization: Bearer <LMPBOT_API_KEY>
 *   -> {"uptimeSeconds": 93784, "uptime": "1d 2h 3m 4s", "serverCount": 3}
 *
 * The bot answers 503 until it's ready, which shows as offline here.
 * Other field names still work as fallbacks (startedAt, uptimeMs, guilds...).
 *
 * Unreachable / non-2xx => reported as offline. Cached 30s per instance.
 */
import type { APIRoute } from 'astro';
import { LMPBOT_STATS_URL } from '../../consts';
import { cached, fetchWithTimeout, json, serverEnv } from '../../lib/server-cache';

export const prerender = false;

export type BotStatus =
  | {
      ok: true;
      online: boolean;
      /** Unix ms the bot came up, so the client can tick uptime live. */
      startedAt: number | null;
      servers: number | null;
      ping: number | null;
      checkedAt: number;
    }
  | { ok: false; error: string };

function pick(obj: any, keys: string[]): unknown {
  for (const k of keys) {
    const v = k.split('.').reduce((o, p) => (o == null ? undefined : o[p]), obj);
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

function num(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

/** First candidate that converts to a number (skips e.g. a `guilds` array). */
function firstNum(obj: any, keys: string[]): number | null {
  for (const k of keys) {
    const n = num(pick(obj, [k]));
    if (n !== null) return n;
  }
  return null;
}

export const GET: APIRoute = async () => {
  const body = await cached<BotStatus>('lmpbot', 30_000, async () => {
    const key = serverEnv('LMPBOT_API_KEY');
    if (!key) return { ok: false, error: 'missing LMPBOT_API_KEY' };
    const checkedAt = Date.now();
    try {
      const res = await fetchWithTimeout(LMPBOT_STATS_URL, {
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      });
      if (!res.ok) {
        console.error(`[lmpbot] stats ${res.status}`);
        return { ok: true, online: false, startedAt: null, servers: null, ping: null, checkedAt };
      }
      const raw: any = await res.json().catch(() => ({}));
      const d = raw?.data ?? raw;

      let startedAt: number | null = null;
      const started = pick(d, ['startedAt', 'started_at', 'readyAt', 'ready_at', 'startTime']);
      if (typeof started === 'string' && isNaN(Number(started))) {
        const t = Date.parse(started);
        startedAt = Number.isFinite(t) ? t : null;
      } else if (num(started) !== null) {
        const n = num(started)!;
        startedAt = n < 1e12 ? n * 1000 : n; // unix seconds or ms
      } else {
        // Explicit units first. A bare `uptime` may be a human string like
        // "1d 2h 3m 4s" (num() rejects it) or a number of seconds.
        const secs = num(pick(d, ['uptimeSeconds', 'uptime_seconds']));
        const ms = num(pick(d, ['uptimeMs', 'uptime_ms']));
        const bare = num(d?.uptime);
        if (secs !== null) startedAt = checkedAt - secs * 1000;
        else if (ms !== null) startedAt = checkedAt - ms;
        else if (bare !== null) startedAt = checkedAt - bare * 1000;
      }

      return {
        ok: true,
        online: pick(d, ['online', 'ok']) !== false,
        startedAt,
        servers: firstNum(d, ['serverCount', 'server_count', 'guildCount', 'guild_count', 'guilds', 'servers', 'guilds.length', 'servers.length']),
        ping: num(pick(d, ['ping', 'wsPing', 'ws_ping', 'latency'])),
        checkedAt,
      };
    } catch {
      return { ok: true, online: false, startedAt: null, servers: null, ping: null, checkedAt };
    }
  });
  return json(body);
};
