/*
 * GitHub days-in-a-row counter on top of the last year's heatmap. Days that
 * are part of the current streak get an outline.
 */
import type { Contributions, Day } from '../../pages/api/contributions';
import { SOCIAL_LINKS } from '../../consts';
import { useT } from '../../i18n/react';
import { usePoll } from './usePoll';
import '../../styles/live-widgets.css';

/** Sunday-first columns, like GitHub. The first one can be a partial week. */
function toWeeks(days: Day[]): Day[][] {
  const weeks: Day[][] = [];
  for (const day of days) {
    if (!weeks.length || weekday(day.date) === 0) weeks.push([]);
    weeks[weeks.length - 1].push(day);
  }
  return weeks;
}
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export default function GithubStreak() {
  const data = usePoll<Contributions>('/api/contributions', 15 * 60_000);
  const { t, lang } = useT();
  const ok = data && data !== 'error' && data.ok ? data : null;

  const dateFormat = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const streakEnd = ok ? ok.days.length - (ok.today ? 0 : 1) : 0;
  const streakDates = new Set(ok?.days.slice(streakEnd - ok.streak, streakEnd).map((d) => d.date));

  return (
    <a className="lw lw-link gh" href={SOCIAL_LINKS.github} target="_blank" rel="noopener noreferrer">
      <div className="lw-head">
        <span className="lw-who">github</span>
        {ok && <span className="lw-right lw-mono">{t('{n} contributions in the last year', { n: ok.total })}</span>}
      </div>

      {!ok && (
        <p className="lw-muted">{data === null ? t('checking...') : t("couldn't check right now")}</p>
      )}

      {ok && (
        <>
          <div className="gh-top">
            <span className="lw-big">{ok.streak}</span>
            <span className="lw-title">{ok.streak === 1 ? t('day in a row') : t('days in a row')}</span>
          </div>
          <span className="lw-sub">
            {[
              !ok.today && (ok.streak > 0 ? t('nothing yet today, clock is ticking') : t('touching grass')),
              t('longest: {n}', { n: ok.longest }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {/* The numbers above say it all for screen readers. */}
          <div className="gh-map" aria-hidden="true">
            {toWeeks(ok.days).map((week) => (
              <div className="gh-week" key={week[0].date}>
                {week.map((d) => (
                  <span
                    key={d.date}
                    className={`gh-day${streakDates.has(d.date) ? ' in-streak' : ''}`}
                    data-level={d.level}
                    style={{ gridRowStart: weekday(d.date) + 1 }}
                    title={`${dateFormat.format(new Date(`${d.date}T00:00:00Z`))}: ${d.count}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      <style>{`
        .gh { display: block; container-type: inline-size; }
        .gh:hover { border-color: color-mix(in oklab, var(--color-accent) 50%, var(--color-border)); }
        .gh-top { display: flex; align-items: baseline; gap: 0.5rem; }
        .gh .lw-sub { display: block; white-space: normal; }
        .gh-map { display: flex; gap: 2px; margin-top: 0.75rem; }
        .gh-week {
          flex: 1 1 0;
          min-width: 0;
          display: grid;
          /* Equal rows, so a partial week still lines up with its weekdays. */
          grid-template-rows: repeat(7, 1fr);
          gap: 2px;
        }
        .gh-day { aspect-ratio: 1; border-radius: 2px; background: var(--color-border); }
        .gh-day[data-level='1'] { background: color-mix(in oklab, var(--color-accent) 35%, var(--color-border)); }
        .gh-day[data-level='2'] { background: color-mix(in oklab, var(--color-accent) 57%, var(--color-border)); }
        .gh-day[data-level='3'] { background: color-mix(in oklab, var(--color-accent) 78%, var(--color-border)); }
        .gh-day[data-level='4'] { background: var(--color-accent); }
        .gh-day.in-streak { outline: 1px solid var(--color-text); outline-offset: -1px; }
        /* A whole year is unreadable on a phone, so show the last six months. */
        @container (max-width: 480px) {
          .gh-week:nth-last-child(n + 27) { display: none; }
        }
      `}</style>
    </a>
  );
}
