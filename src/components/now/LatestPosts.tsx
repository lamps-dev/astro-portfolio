/*
 * Newest Mastodon and Bluesky post, one card each.
 */
import type { LatestPosts as Posts, SocialPost } from '../../pages/api/posts';
import { SOCIAL_LINKS } from '../../consts';
import { useT } from '../../i18n/react';
import { formatSpan, usePoll } from './usePoll';
import '../../styles/live-widgets.css';

const SITES = [
  { id: 'mastodon', color: '#6364ff' },
  { id: 'bluesky', color: '#1185fe' },
] as const;

export default function LatestPosts() {
  const data = usePoll<Posts>('/api/posts', 5 * 60_000);
  const { t } = useT();
  const ok = data && data !== 'error' && data.ok ? data : null;

  const footer = (post: SocialPost) =>
    [
      post.likes > 0 && `♥ ${post.likes}`,
      post.reposts > 0 && `↻ ${post.reposts}`,
      post.attachments > 0 && `📎 ${post.attachments}`,
    ]
      .filter(Boolean)
      .join('  ');

  return (
    <>
      {SITES.map(({ id, color }) => {
        const post = ok?.[id];
        return (
          <a
            key={id}
            className="lw lw-link post"
            style={{ '--post-color': color } as React.CSSProperties}
            href={post?.url ?? SOCIAL_LINKS[id]}
            target="_blank"
            rel="noopener noreferrer"
          >
            <div className="lw-head">
              <span className="lw-dot post-dot" />
              <span className="lw-who">{id}</span>
              {post && (
                <time className="lw-right lw-mono" dateTime={post.createdAt}>
                  {t('{ago} ago', { ago: formatSpan(Date.now() - Date.parse(post.createdAt)).split(' ')[0] })}
                </time>
              )}
            </div>
            {post ? (
              <>
                <p className="post-text">{post.text || t('(no text, go look)')}</p>
                <span className="lw-mono">{footer(post)}</span>
              </>
            ) : (
              <p className="lw-muted">{data === null ? t('checking...') : t('no post to show right now')}</p>
            )}
          </a>
        );
      })}
      <style>{`
        .post { display: flex; flex-direction: column; }
        .post:hover { border-color: color-mix(in oklab, var(--post-color) 55%, var(--color-border)); }
        .post-dot { background: var(--post-color); }
        .post-text {
          margin: 0 0 0.5rem;
          font-size: 0.9rem;
          line-height: 1.45;
          color: var(--color-text);
          white-space: pre-line;
          overflow-wrap: anywhere;
          display: -webkit-box;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 5;
          overflow: hidden;
        }
        .post .lw-mono:last-child { margin-top: auto; }
      `}</style>
    </>
  );
}
