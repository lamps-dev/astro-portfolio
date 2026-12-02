/*
 * LmpBot status: online/offline, live-ticking uptime, server count.
 */
import { useEffect, useState } from 'react';
import type { BotStatus as BotStatusData } from '../../pages/api/lmpbot';
import { useT } from '../../i18n/react';
import { formatSpan, usePoll } from './usePoll';
import '../../styles/live-widgets.css';

export default function BotStatus() {
  const data = usePoll<BotStatusData>('/api/lmpbot', 30_000);
  const { t } = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const ok = data && data !== 'error' && data.ok ? data : null;
  const online = !!ok?.online;
  const state = data === null ? 'checking' : !ok ? 'unknown' : online ? 'online' : 'offline';

  return (
    <div className={`lw bot bot-${state}`} role="status" aria-live="polite">
      <div className="lw-head">
        <span className="lw-who">lmpbot</span>
        <span className="lw-right bot-state">
          <span className={`lw-dot ${online ? 'pulse' : ''}`} />
          {state === 'checking' ? t('checking...') : state === 'unknown' ? t('unknown') : t(state)}
        </span>
      </div>

      {state === 'unknown' && <p className="lw-muted">{t('status endpoint not reachable')}</p>}
      {state === 'offline' && <p className="lw-muted">{t('bot is down rn, probably restarting')}</p>}
      {online && ok && (
        <ul className="lw-stats">
          <li>
            <span className="lw-k">{t('uptime')}</span>
            <span className="lw-v">{ok.startedAt ? formatSpan(now - ok.startedAt) : '—'}</span>
          </li>
          <li>
            <span className="lw-k">{t('servers')}</span>
            <span className="lw-v">{ok.servers != null ? ok.servers.toLocaleString() : '—'}</span>
          </li>
          {ok.ping != null && (
            <li>
              <span className="lw-k">{t('ping')}</span>
              <span className="lw-v">{Math.round(ok.ping)}ms</span>
            </li>
          )}
        </ul>
      )}

      <style>{`
        .bot-state {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          font-family: var(--font-mono);
          font-size: 0.7rem;
          color: var(--color-muted);
        }
        .bot-online .lw-dot { background: oklch(72% 0.19 150); }
        .bot-online .bot-state { color: oklch(62% 0.17 150); }
        .bot-offline .lw-dot { background: oklch(62% 0.2 25); }
        .bot-offline .bot-state { color: oklch(62% 0.2 25); }
      `}</style>
    </div>
  );
}
