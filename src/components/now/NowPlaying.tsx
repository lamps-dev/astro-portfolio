/*
 * Now playing / last scrobbled track, from /api/now-playing (ListenBrainz).
 */
import { useEffect, useState } from 'react';
import type { NowPlaying as NowPlayingData } from '../../pages/api/now-playing';
import { useT } from '../../i18n/react';
import { formatSpan, usePoll } from './usePoll';
import '../../styles/live-widgets.css';

export default function NowPlaying() {
  const data = usePoll<NowPlayingData>('/api/now-playing', 20_000);
  const { t } = useT();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const playing = data && data !== 'error' && data.ok && data.playing;

  return (
    <div className={`lw now-playing ${playing ? 'is-playing' : ''}`} role="status" aria-live="polite">
      <div className="lw-head">
        <span className="lw-who">{playing ? t('now playing') : t('last played')}</span>
        {playing && (
          <span className="np-eq" aria-hidden="true">
            <i /><i /><i />
          </span>
        )}
      </div>

      {data === null && <p className="lw-muted">{t('tuning in...')}</p>}
      {(data === 'error' || (data && !data.ok)) && (
        <p className="lw-muted">{t('scrobbles unavailable')}</p>
      )}
      {data && data !== 'error' && data.ok && !data.track && (
        <p className="lw-muted">{t('nothing scrobbled yet')}</p>
      )}

      {data && data !== 'error' && data.ok && data.track && (
        <a className="lw-link np-row" href={data.url ?? data.profile} target="_blank" rel="noopener noreferrer">
          {data.art ? (
            <img className="np-art" src={data.art} alt="" width={48} height={48} loading="lazy" />
          ) : (
            <span className="np-art np-art-empty" aria-hidden="true">♪</span>
          )}
          <span className="np-text">
            <span className="lw-title">{data.track}</span>
            <span className="lw-sub">{data.artist}{data.album ? ` · ${data.album}` : ''}</span>
            {!data.playing && data.playedAt && (
              <span className="lw-mono">{t('{ago} ago', { ago: formatSpan(Date.now() - data.playedAt).split(' ')[0] })}</span>
            )}
          </span>
        </a>
      )}

      <style>{`
        .now-playing.is-playing {
          border-color: color-mix(in oklab, #d51007 45%, var(--color-border));
        }
        .np-row {
          display: flex;
          gap: 0.7rem;
          align-items: center;
          min-width: 0;
        }
        .np-art {
          width: 48px;
          height: 48px;
          border-radius: 8px;
          object-fit: cover;
          flex: none;
          outline: 1px solid color-mix(in oklab, var(--color-text) 10%, transparent);
          outline-offset: -1px;
        }
        .np-art-empty {
          display: grid;
          place-items: center;
          background: var(--color-border);
          color: var(--color-muted);
          font-size: 1.2rem;
        }
        .np-text {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        .np-eq {
          display: inline-flex;
          align-items: flex-end;
          gap: 2px;
          height: 10px;
        }
        .np-eq i {
          width: 2px;
          background: #d51007;
          border-radius: 1px;
          animation: np-eq 0.9s ease-in-out infinite;
        }
        .np-eq i:nth-child(2) { animation-delay: -0.3s; }
        .np-eq i:nth-child(3) { animation-delay: -0.6s; }
        @keyframes np-eq {
          0%, 100% { height: 3px; }
          50% { height: 10px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .np-eq i { animation: none; height: 7px; }
        }
      `}</style>
    </div>
  );
}
