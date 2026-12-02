/*
 * Local time in Montpellier + a vibe check on whether Lamp is awake.
 * The schedule is deliberately not shown on the page, just the guess.
 */
import { useEffect, useState } from 'react';
import { HOME_CITY, HOME_TIMEZONE } from '../../consts';
import { useT } from '../../i18n/react';
import '../../styles/live-widgets.css';

// Minutes after midnight. Weekends wake time is a vibe (somewhere 7-9am).
const WEEKDAY_WAKE = 6 * 60;
const WEEKEND_WAKE = 8 * 60;
const SLEEP = 22 * 60;

function parisParts(d: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: HOME_TIMEZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return {
    weekday: get('weekday'),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    second: Number(get('second')),
  };
}

export function isProbablyAwake(d: Date): boolean {
  const { weekday, hour, minute } = parisParts(d);
  const mins = hour * 60 + minute;
  const weekend = weekday === 'Sat' || weekday === 'Sun';
  return mins >= (weekend ? WEEKEND_WAKE : WEEKDAY_WAKE) && mins < SLEEP;
}

export default function LocalTime() {
  const [now, setNow] = useState<Date | null>(null);
  const { t, lang } = useT();

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const awake = now ? isProbablyAwake(now) : null;
  const time = now
    ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, {
        timeZone: HOME_TIMEZONE,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(now)
    : '--:--:--';
  const day = now
    ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, {
        timeZone: HOME_TIMEZONE,
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      }).format(now)
    : '';

  // Visitor's offset vs Montpellier, e.g. "+6h from you".
  let diff = '';
  if (now) {
    const here = new Date(now.toLocaleString('en-US'));
    const there = new Date(now.toLocaleString('en-US', { timeZone: HOME_TIMEZONE }));
    // Minutes, rounded to 15 so odd zones like Kathmandu (+5:45) stay exact.
    const mins = Math.round((there.getTime() - here.getTime()) / 6e4 / 15) * 15;
    const abs = Math.abs(mins);
    const span = `${Math.floor(abs / 60)}h${abs % 60 ? String(abs % 60).padStart(2, '0') : ''}`;
    diff = mins === 0 ? t('same time as you') : t('{h} from you', { h: (mins > 0 ? '+' : '-') + span });
  }

  return (
    <div className="lw local-time" role="status">
      <div className="lw-head">
        <span className="lw-who">{t('local time in {city}', { city: HOME_CITY })}</span>
      </div>
      <div className="lw-big" suppressHydrationWarning>{time}</div>
      <div className="lw-mono lt-day">{day}{diff && <> · {diff}</>}</div>
      {awake !== null && (
        <div className={`lt-vibe ${awake ? 'awake' : 'asleep'}`}>
          <span aria-hidden="true">{awake ? '☀️' : '💤'}</span>
          {awake ? t('probably awake') : t('probably asleep')}
        </div>
      )}
      <style>{`
        .lt-day { margin-top: 0.2rem; }
        .lt-vibe {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          margin-top: 0.55rem;
          padding: 0.2rem 0.55rem;
          border-radius: 999px;
          font-family: var(--font-mono);
          font-size: 0.75rem;
          border: 1px solid var(--color-border);
        }
        .lt-vibe.awake {
          color: oklch(55% 0.15 85);
          border-color: color-mix(in oklab, oklch(75% 0.15 85) 50%, var(--color-border));
        }
        .dark .lt-vibe.awake { color: oklch(82% 0.14 85); }
        .lt-vibe.asleep {
          color: color-mix(in oklab, var(--color-accent) 80%, var(--color-text));
          border-color: color-mix(in oklab, var(--color-accent) 40%, var(--color-border));
        }
      `}</style>
    </div>
  );
}
