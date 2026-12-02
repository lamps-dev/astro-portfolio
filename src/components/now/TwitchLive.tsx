/*
 * Twitch live badge: purple + glowing when live, grey when offline.
 */
import type { TwitchStatus } from '../../pages/api/twitch';
import { TWITCH_USERNAME } from '../../consts';
import { useT } from '../../i18n/react';
import { formatSpan, usePoll } from './usePoll';
import '../../styles/live-widgets.css';

export default function TwitchLive() {
  const data = usePoll<TwitchStatus>('/api/twitch', 60_000);
  const { t } = useT();
  const ok = data && data !== 'error' && data.ok ? data : null;
  const live = !!ok?.live;
  const url = ok?.url ?? `https://twitch.tv/${TWITCH_USERNAME}`;

  return (
    <a
      className={`lw lw-link twitch ${live ? 'is-live' : 'is-off'}`}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-live="polite"
    >
      <div className="lw-head">
        <span className="lw-who">twitch</span>
        <span className="lw-right tw-badge">
          <span className={`lw-dot ${live ? 'pulse' : ''}`} />
          {data === null ? '...' : !ok ? '?' : live ? t('LIVE') : t('offline')}
        </span>
      </div>

      {live ? (
        <>
          <span className="lw-title">{ok?.title || t('streaming right now')}</span>
          <span className="lw-sub">
            {[ok?.game, ok?.viewers != null ? t('{n} watching', { n: ok.viewers }) : null,
              ok?.startedAt ? t('up {time}', { time: formatSpan(Date.now() - Date.parse(ok.startedAt)) }) : null]
              .filter(Boolean)
              .join(' · ') || t('come hang out')}
          </span>
        </>
      ) : (
        <>
          <span className="lw-title">twitch.tv/{TWITCH_USERNAME}</span>
          <span className="lw-sub">
            {data === 'error' || (data && !data.ok)
              ? t("couldn't check right now")
              : t('not live, follow so you catch the next one')}
          </span>
        </>
      )}

      <style>{`
        .twitch {
          display: flex;
          flex-direction: column;
        }
        .tw-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.15rem 0.5rem;
          border-radius: 999px;
          font-family: var(--font-mono);
          font-size: 0.68rem;
          font-weight: 600;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: var(--color-muted);
          border: 1px solid var(--color-border);
        }
        .twitch.is-live {
          border-color: #9146ff;
          box-shadow: 0 0 0 1px #9146ff44, 0 0 22px -4px #9146ff99;
        }
        .twitch.is-live .tw-badge {
          background: #9146ff;
          border-color: #9146ff;
          color: #fff;
        }
        .twitch.is-live .lw-dot { background: #fff; }
        .twitch.is-off:hover { border-color: color-mix(in oklab, #9146ff 40%, var(--color-border)); }
      `}</style>
    </a>
  );
}
