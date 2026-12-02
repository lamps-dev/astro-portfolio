export const AGE = 13;
export const SITE_TITLE = 'Lamp';
export const SITE_DESCRIPTION = `Lamp's Portfolio. I'm ${AGE}, and I code things.`;
export const SITE_URL = 'https://lamps-dev.dev';

/** GitHub handle used for the live changelog feed (/api/commits). */
export const GITHUB_USERNAME = 'lamps-dev';

/** "owner/repo" the changelog pulls its commits from. */
export const GITHUB_REPO = 'lamps-dev/astro-portfolio';
export const GALLERY_GITHUB_REPO = 'lamps-dev/portfolio-gallery';

/** YouTube handle (no leading @) the /youtube page pulls uploads from. */
export const YOUTUBE_HANDLE = 'ilovelampadaire';

/**
 * Optional channel ID (UC...). Set it to skip the handle lookup in
 * /api/youtube; leave empty to resolve YOUTUBE_HANDLE at runtime.
 */
export const YOUTUBE_CHANNEL_ID = '';

/**
 * Manual category overrides for /youtube, keyed by video ID.
 *
 * Everything is categorised automatically, but once a broadcast ends YouTube
 * gives archived streams and finished premieres identical metadata, so
 * archives fall back to "stream". Pin the odd one out here, e.g.
 *   'dQw4w9WgXcQ': 'video',
 */
export const YOUTUBE_TYPE_OVERRIDES: Record<string, 'stream' | 'video' | 'short'> = {};

export const SOCIAL_LINKS = {
  github: 'https://github.com/lamps-dev',
  youtube: 'https://youtube.com/@ilovelampadaire',
  mastodon: 'https://mastodon.social/@lampyt',
  discord: 'https://discord.gg/sZxmbu4ZrG',
  bluesky: 'https://bsky.app/profile/lamps-dev.bsky.social',
  email: 'mailto:rimit58872@pm.me'
} as const;

export const NAV_LINKS = [
  { href: '/', label: 'home' },
  { href: '/projects', label: 'projects' },
  { href: '/gallery', label: 'gallery' },
  { href: '/youtube', label: 'youtube' },
  { href: '/about', label: 'about' },
  { href: '/uses', label: 'uses' },
  { href: '/now', label: 'now' },
  { href: '/blog', label: 'blog' },
  { href: '/changelog', label: 'changelog' },
  { href: '/privacy', label: 'privacy policy' },
  { href: '/tos', label: 'tos' },
] as const;

/**
 * Link for the site-wide sunset banner (SunsetNotice.astro). Point this at
 * the blog post explaining the move once it exists.
 */
export const SUNSET_POST_URL = '/blog/portfolio-sunset';

/* ---- /now page live widgets ---- */

/** Timezone + label for the "local time" widget on /now. */
export const HOME_TIMEZONE = 'Europe/Paris';
export const HOME_CITY = 'Montpellier';

/** Twitch login for the live badge (/api/twitch). */
export const TWITCH_USERNAME = 'lampyt';

/** ListenBrainz user for "now playing" (/api/now-playing). No key needed. */
export const LISTENBRAINZ_USERNAME = 'lampyts';

/**
 * LmpBot stats endpoint (/api/lmpbot). The route calls this with
 * `Authorization: Bearer $LMPBOT_API_KEY`. See the comment at the top of
 * src/pages/api/lmpbot.ts for the response shape it expects.
 */
export const LMPBOT_STATS_URL = 'https://lmpbot-api.sillycat.cloud/stats';

/** Sub-count milestones start here and then go every MILESTONE_STEP. */
export const SUB_MILESTONE_START = 300;
export const SUB_MILESTONE_STEP = 100;
