/*
 * /api/now-playing
 *
 * Latest Last.fm scrobble for LASTFM_USERNAME. The API key (LASTFM_API_KEY)
 * stays server-side. Get one free at https://www.last.fm/api/account/create.
 * Cached 20s per instance.
 */
import type { APIRoute } from 'astro';
import { LASTFM_USERNAME } from '../../consts';
import { cached, fetchWithTimeout, json, serverEnv } from '../../lib/server-cache';

export const prerender = false;

export type NowPlaying =
  | {
      ok: true;
      playing: boolean;
      track: string;
      artist: string;
      album: string | null;
      art: string | null;
      url: string | null;
      /** Unix ms of the scrobble; null while it's playing right now. */
      playedAt: number | null;
      profile: string;
    }
  | { ok: true; playing: false; track: null; profile: string }
  | { ok: false; error: string };

export const GET: APIRoute = async () => {
  const body = await cached<NowPlaying>('now-playing', 20_000, async () => {
    const key = serverEnv('LASTFM_API_KEY');
    if (!key) return { ok: false, error: 'missing LASTFM_API_KEY' };
    const profile = `https://www.last.fm/user/${encodeURIComponent(LASTFM_USERNAME)}`;
    try {
      const url = new URL('https://ws.audioscrobbler.com/2.0/');
      url.search = new URLSearchParams({
        method: 'user.getrecenttracks',
        user: LASTFM_USERNAME,
        api_key: key,
        format: 'json',
        limit: '1',
      }).toString();
      const res = await fetchWithTimeout(url.toString());
      if (!res.ok) return { ok: false, error: `last.fm ${res.status}` };
      const j: any = await res.json();
      const t = j?.recenttracks?.track;
      const track = Array.isArray(t) ? t[0] : t;
      if (!track) return { ok: true, playing: false, track: null, profile };
      const images: any[] = Array.isArray(track.image) ? track.image : [];
      const art = images.at(-1)?.['#text'] || null;
      return {
        ok: true,
        playing: track['@attr']?.nowplaying === 'true',
        track: track.name,
        artist: track.artist?.['#text'] ?? track.artist?.name ?? '',
        album: track.album?.['#text'] || null,
        // Last.fm's "no art" placeholder star isn't worth showing.
        art: art && !art.includes('2a96cbd8b46e442fc41c2b86b821562f') ? art : null,
        url: track.url ?? null,
        playedAt: track.date?.uts ? Number(track.date.uts) * 1000 : null,
        profile,
      };
    } catch {
      return { ok: false, error: 'fetch failed' };
    }
  });
  return json(body);
};
