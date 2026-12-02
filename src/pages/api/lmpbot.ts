/*
 * /api/lmpbot
 *
 * Proxies LmpBot's own stats endpoint (LMPBOT_STATS_URL in consts.ts) so the
 * key never reaches the browser. Sends:
 *
 *   GET <LMPBOT_STATS_URL>
 *   Authorization: Bearer <LMPBOT_API_KEY>
 *   X-API-Key: <LMPBOT_API_KEY>
 *
 * The bot should answer with JSON like this (field names are flexible, see
 * `pick` below):
 *
 *   {
 *     "uptime": 123456,            // seconds since the bot started (or "startedAt": ISO/unix ms)
 *     "guilds": 42,                // server count (or "servers" / "serverCount" / "guildCount")
 *     "ping": 87                   // OPTIONAL: websocket ping in ms
 *   }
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

export const GET: APIRoute = async () => {
  const body = await cached<BotStatus>('lmpbot', 30_000, async () => {
    const key = serverEnv('LMPBOT_API_KEY');
    if (!key) return { ok: false, error: 'missing LMPBOT_API_KEY' };
    const checkedAt = Date.now();
    try {
      const res = await fetchWithTimeout(LMPBOT_STATS_URL, {
        headers: { Authorization: `Bearer ${key}`, 'X-API-Key': key, Accept: 'application/json' },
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
        const up = num(pick(d, ['uptime', 'uptimeSeconds', 'uptime_seconds', 'uptimeMs', 'uptime_ms']));
        if (up !== null) {
          // Heuristic: Discord.js `client.uptime` is ms. Anything over ~50 days
          // in "seconds" is more likely ms.
          const isMs = 'uptimeMs' in d || 'uptime_ms' in d || up > 50 * 86400;
          startedAt = checkedAt - (isMs ? up : up * 1000);
        }
      }

      return {
        ok: true,
        online: pick(d, ['online', 'ok']) !== false,
        startedAt,
        servers: num(pick(d, ['guilds', 'servers', 'serverCount', 'server_count', 'guildCount', 'guild_count', 'guilds.length'])),
        ping: num(pick(d, ['ping', 'wsPing', 'ws_ping', 'latency'])),
        checkedAt,
      };
    } catch {
      return { ok: true, online: false, startedAt: null, servers: null, ping: null, checkedAt };
    }
  });
  return json(body);
};
