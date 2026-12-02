/*
 * /api/twitch
 *
 * Is Lamp live on Twitch? Two ways to find out:
 *
 *   1. Twitch Helix, if TWITCH_CLIENT_ID + TWITCH_CLIENT_SECRET are set
 *      (app access token, no user login needed). Gives title, game, viewers.
 *   2. Otherwise decapi.me, a keyless community proxy. Gives uptime + title.
 *
 * Cached 60s per instance.
 */
import type { APIRoute } from 'astro';
import { TWITCH_USERNAME } from '../../consts';
import { cached, fetchWithTimeout, json, serverEnv } from '../../lib/server-cache';

export const prerender = false;

export type TwitchStatus =
  | {
      ok: true;
      live: boolean;
      login: string;
      url: string;
      title: string | null;
      game: string | null;
      viewers: number | null;
      startedAt: string | null;
    }
  | { ok: false; error: string };

let appToken: { token: string; expires: number } | null = null;

async function helixToken(id: string, secret: string): Promise<string> {
  if (appToken && appToken.expires > Date.now() + 60_000) return appToken.token;
  const res = await fetchWithTimeout('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' }),
  });
  if (!res.ok) throw new Error(`twitch token ${res.status}`);
  const j: any = await res.json();
  appToken = { token: j.access_token, expires: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return appToken.token;
}

const base = {
  login: TWITCH_USERNAME,
  url: `https://twitch.tv/${TWITCH_USERNAME}`,
};

async function viaHelix(id: string, secret: string): Promise<TwitchStatus> {
  const token = await helixToken(id, secret);
  const res = await fetchWithTimeout(
    `https://api.twitch.tv/helix/streams?user_login=${encodeURIComponent(TWITCH_USERNAME)}`,
    { headers: { 'Client-Id': id, Authorization: `Bearer ${token}` } },
  );
  if (res.status === 401) appToken = null;
  if (!res.ok) return { ok: false, error: `twitch ${res.status}` };
  const s: any = (await res.json())?.data?.[0];
  return {
    ok: true,
    ...base,
    live: !!s,
    title: s?.title ?? null,
    game: s?.game_name || null,
    viewers: typeof s?.viewer_count === 'number' ? s.viewer_count : null,
    startedAt: s?.started_at ?? null,
  };
}

async function viaDecapi(): Promise<TwitchStatus> {
  const user = encodeURIComponent(TWITCH_USERNAME);
  const res = await fetchWithTimeout(`https://decapi.me/twitch/uptime/${user}`);
  if (!res.ok) return { ok: false, error: `decapi ${res.status}` };
  const uptime = (await res.text()).trim();
  // Offline -> "lampyt is offline". Live -> "1 hour, 2 minutes".
  const live = !/offline|not found|error/i.test(uptime) && /\d/.test(uptime);
  let title: string | null = null;
  let game: string | null = null;
  if (live) {
    const [t, g] = await Promise.all([
      fetchWithTimeout(`https://decapi.me/twitch/title/${user}`).then((r) => (r.ok ? r.text() : '')).catch(() => ''),
      fetchWithTimeout(`https://decapi.me/twitch/game/${user}`).then((r) => (r.ok ? r.text() : '')).catch(() => ''),
    ]);
    title = t.trim() || null;
    game = g.trim() || null;
  }
  return { ok: true, ...base, live, title, game, viewers: null, startedAt: null };
}

export const GET: APIRoute = async () => {
  const body = await cached<TwitchStatus>('twitch', 60_000, async () => {
    try {
      const id = serverEnv('TWITCH_CLIENT_ID');
      const secret = serverEnv('TWITCH_CLIENT_SECRET');
      return id && secret ? await viaHelix(id, secret) : await viaDecapi();
    } catch {
      return { ok: false, error: 'fetch failed' };
    }
  });
  return json(body);
};
