/*
 * /api/posts
 *
 * Lamp's newest post on Mastodon and on Bluesky, both through their public
 * keyless APIs. Replies and reposts are skipped. Each side is null if there's
 * nothing to show or it failed, so one being down doesn't hide the other.
 *
 * Fetched here and not in the browser so visitors' IPs never reach either
 * site. Cached 5 minutes per instance.
 */
import type { APIRoute } from 'astro';
import { SOCIAL_LINKS } from '../../consts';
import { cached, fetchWithTimeout, json } from '../../lib/server-cache';

export const prerender = false;

export type SocialPost = {
  text: string;
  url: string;
  createdAt: string;
  likes: number;
  reposts: number;
  /** Images, videos and so on. Only counted, not shown. */
  attachments: number;
};
export type LatestPosts =
  | { ok: true; mastodon: SocialPost | null; bluesky: SocialPost | null }
  | { ok: false; error: string };

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Mastodon posts are HTML. React escapes the result, so plain text is enough. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    // The parts of long links Mastodon hides, e.g. the "https://www.".
    .replace(/<span class="invisible">[^<]*<\/span>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? whole;
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .trim();
}

async function getJson(url: string): Promise<any> {
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
}

let mastodonId: string | null = null;

async function mastodon(): Promise<SocialPost | null> {
  const { origin, pathname } = new URL(SOCIAL_LINKS.mastodon);
  if (!mastodonId) {
    const acct = encodeURIComponent(pathname.replace('/@', ''));
    mastodonId = String((await getJson(`${origin}/api/v1/accounts/lookup?acct=${acct}`)).id);
  }
  const [post] = await getJson(
    `${origin}/api/v1/accounts/${mastodonId}/statuses?exclude_replies=true&exclude_reblogs=true&limit=1`,
  );
  if (!post) return null;
  return {
    // A content warning is there for a reason: show that and not the post.
    text: post.spoiler_text ? `CW: ${post.spoiler_text}` : htmlToText(post.content ?? ''),
    url: post.url,
    createdAt: post.created_at,
    likes: post.favourites_count ?? 0,
    reposts: post.reblogs_count ?? 0,
    attachments: post.media_attachments?.length ?? 0,
  };
}

async function bluesky(): Promise<SocialPost | null> {
  const handle = new URL(SOCIAL_LINKS.bluesky).pathname.split('/').pop()!;
  let post: any;
  let cursor = '';
  // Bluesky can't leave reposts out, so dig through up to 300 entries.
  for (let page = 0; page < 3 && !post; page++) {
    const data = await getJson(
      `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${handle}&filter=posts_no_replies&limit=100${cursor}`,
    );
    // `reason` marks a repost of something else.
    post = data.feed?.find((item: any) => !item.reason)?.post;
    if (!data.cursor) break;
    cursor = `&cursor=${encodeURIComponent(data.cursor)}`;
  }
  if (!post) return null;
  const media = post.embed?.media ?? post.embed;
  return {
    text: post.record?.text ?? '',
    url: `${SOCIAL_LINKS.bluesky}/post/${post.uri.split('/').pop()}`,
    createdAt: post.record?.createdAt ?? post.indexedAt,
    likes: post.likeCount ?? 0,
    reposts: post.repostCount ?? 0,
    attachments: media?.images?.length ?? (media?.playlist ? 1 : 0),
  };
}

export const GET: APIRoute = async () =>
  json(
    await cached<LatestPosts>('posts', 5 * 60_000, async () => {
      const [m, b] = await Promise.allSettled([mastodon(), bluesky()]);
      if (m.status === 'rejected' && b.status === 'rejected') return { ok: false, error: 'fetch failed' };
      return {
        ok: true,
        mastodon: m.status === 'fulfilled' ? m.value : null,
        bluesky: b.status === 'fulfilled' ? b.value : null,
      };
    }),
  );
