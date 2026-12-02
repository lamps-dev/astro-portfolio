/*
 * /api/youtube/subs
 *
 * Subscriber count for the /now sub counter. One channels.list call (1 quota
 * unit), cached 2 minutes => ~720 units/day worst case, on top of the budget
 * described in ./index.ts.
 *
 * Heads up: YouTube rounds public sub counts to 3 significant figures, so
 * once you're past 1,000 it moves in steps (1.23K -> 1.24K).
 */
import type { APIRoute } from 'astro';
import { YOUTUBE_CHANNEL_ID, YOUTUBE_HANDLE } from '../../../consts';
import { describeYouTubeError, youtubeApiKey, ytFetch } from '../../../lib/youtube';
import { cached, json } from '../../../lib/server-cache';

export const prerender = false;

export type SubCount =
  | { ok: true; subscribers: number; hidden: boolean; url: string; fetchedAt: number }
  | { ok: false; error: string };

export const GET: APIRoute = async () => {
  const body = await cached<SubCount>('yt-subs', 120_000, async () => {
    const key = youtubeApiKey();
    if (!key) return { ok: false, error: 'missing YOUTUBE_API_KEY' };
    try {
      const params: Record<string, string> = { part: 'statistics' };
      if (YOUTUBE_CHANNEL_ID) params.id = YOUTUBE_CHANNEL_ID;
      else params.forHandle = `@${YOUTUBE_HANDLE}`;
      const j = await ytFetch<any>('channels', params, key);
      const stats = j?.items?.[0]?.statistics;
      if (!stats) return { ok: false, error: 'channel not found' };
      return {
        ok: true,
        subscribers: Number(stats.subscriberCount ?? 0),
        hidden: !!stats.hiddenSubscriberCount,
        url: `https://youtube.com/@${YOUTUBE_HANDLE}`,
        fetchedAt: Date.now(),
      };
    } catch (err) {
      return { ok: false, error: describeYouTubeError(err) };
    }
  }, 60_000);
  return json(body);
};
