/*
 * /api/now-playing
 *
 * What Lamp is listening to, from ListenBrainz (https://listenbrainz.org).
 * Free, open source, no API key needed. Checks "playing now" first, then
 * falls back to the most recent listen. Cover art comes from the Cover Art
 * Archive when ListenBrainz has matched the track to a MusicBrainz release.
 *
 * LISTENBRAINZ_TOKEN is OPTIONAL: reads work without it, a token just gets a
 * higher rate limit. Cached 20s per instance.
 */
import type { APIRoute } from 'astro';
import { LISTENBRAINZ_USERNAME } from '../../consts';
import { cached, fetchWithTimeout, json, serverEnv } from '../../lib/server-cache';

export const prerender = false;

const API = 'https://api.listenbrainz.org/1';

export type NowPlaying =
  | {
      ok: true;
      playing: boolean;
      track: string;
      artist: string;
      album: string | null;
      art: string | null;
      url: string | null;
      /** Unix ms of the listen; null while it's playing right now. */
      playedAt: number | null;
      profile: string;
    }
  | { ok: true; playing: false; track: null; profile: string }
  | { ok: false; error: string };

type Listen = {
  listened_at?: number;
  track_metadata?: {
    track_name?: string;
    artist_name?: string;
    release_name?: string;
    additional_info?: Record<string, any>;
    mbid_mapping?: { release_mbid?: string; recording_mbid?: string; caa_release_mbid?: string; caa_id?: number };
  };
};

async function lb(path: string): Promise<Listen | null> {
  const token = serverEnv('LISTENBRAINZ_TOKEN');
  const res = await fetchWithTimeout(`${API}${path}`, {
    headers: { Accept: 'application/json', ...(token ? { Authorization: `Token ${token}` } : {}) },
  });
  if (!res.ok) throw new Error(`listenbrainz ${res.status}`);
  const j: any = await res.json();
  return j?.payload?.listens?.[0] ?? null;
}

export const GET: APIRoute = async () => {
  const body = await cached<NowPlaying>('now-playing', 20_000, async () => {
    const user = encodeURIComponent(LISTENBRAINZ_USERNAME);
    const profile = `https://listenbrainz.org/user/${user}/`;
    try {
      const now = await lb(`/user/${user}/playing-now`);
      const listen = now ?? (await lb(`/user/${user}/listens?count=1`));
      const m = listen?.track_metadata;
      if (!m?.track_name) return { ok: true, playing: false, track: null, profile };

      const info = m.additional_info ?? {};
      const map = m.mbid_mapping ?? {};
      const releaseMbid = map.caa_release_mbid ?? map.release_mbid ?? info.release_mbid ?? null;
      const recordingMbid = map.recording_mbid ?? info.recording_mbid ?? null;
      // Playing-now entries carry no mbid_mapping yet; for those, link the
      // track out to wherever it's playing if the player told us.
      const url = recordingMbid
        ? `https://musicbrainz.org/recording/${recordingMbid}`
        : (info.origin_url as string | undefined) ?? null;

      return {
        ok: true,
        playing: !!now,
        track: m.track_name,
        artist: m.artist_name ?? '',
        album: m.release_name || null,
        art: releaseMbid ? `https://coverartarchive.org/release/${releaseMbid}/front-250` : null,
        url,
        playedAt: !now && listen?.listened_at ? listen.listened_at * 1000 : null,
        profile,
      };
    } catch {
      return { ok: false, error: 'fetch failed' };
    }
  });
  return json(body);
};
