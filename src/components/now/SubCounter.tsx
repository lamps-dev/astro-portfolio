/*
 * Live YouTube subscriber counter with odometer digits.
 *
 * Milestones start at SUB_MILESTONE_START (300) and go every
 * SUB_MILESTONE_STEP (100). At/after one it gets a club badge, and it goes
 * full brrr (shake + confetti) when:
 *   - the count crosses a milestone while you're watching, or
 *   - you open the page shortly after a milestone was hit (first 10 subs past it).
 */
import { useEffect, useRef, useState } from 'react';
import type { SubCount } from '../../pages/api/youtube/subs';
import { SOCIAL_LINKS, SUB_MILESTONE_START, SUB_MILESTONE_STEP } from '../../consts';
import { useT } from '../../i18n/react';
import { prefersReducedMotion, usePoll } from './usePoll';
import '../../styles/live-widgets.css';

function milestoneFor(n: number): number | null {
  if (n < SUB_MILESTONE_START) return null;
  return SUB_MILESTONE_START + Math.floor((n - SUB_MILESTONE_START) / SUB_MILESTONE_STEP) * SUB_MILESTONE_STEP;
}
function nextMilestone(n: number): number {
  const m = milestoneFor(n);
  return m === null ? SUB_MILESTONE_START : m + SUB_MILESTONE_STEP;
}

function Digit({ d }: { d: string }) {
  if (!/\d/.test(d)) return <span className="sc-sep">{d}</span>;
  return (
    <span className="sc-digit" aria-hidden="true">
      <span className="sc-strip" style={{ transform: `translateY(-${Number(d) * 10}%)` }}>
        {'0123456789'.split('').map((c) => <span key={c}>{c}</span>)}
      </span>
    </span>
  );
}

const CONFETTI = ['#c25ea5', '#7961d3', '#ff0033', '#ffd166', '#06d6a0', '#4cc9f0'];

export default function SubCounter() {
  const data = usePoll<SubCount>('/api/youtube/subs', 60_000);
  const { t } = useT();
  const ok = data && data !== 'error' && data.ok ? data : null;
  const real = ok?.subscribers ?? null;

  // Count up from 0 on first load; afterwards the odometer rolls on its own.
  const [shown, setShown] = useState(0);
  const [brrr, setBrrr] = useState(0);
  const prev = useRef<number | null>(null);
  const card = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (real === null) return;
    const before = prev.current;
    prev.current = real;

    if (before === null) {
      let frame = 0;
      let brrrTimer = 0;
      if (prefersReducedMotion()) setShown(real);
      else {
        const start = performance.now();
        const dur = 1400;
        const step = (ts: number) => {
          const p = Math.min(1, (ts - start) / dur);
          setShown(Math.round(real * (1 - Math.pow(1 - p, 3))));
          if (p < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      }
      const m = milestoneFor(real);
      if (m !== null && real - m < 10) brrrTimer = window.setTimeout(() => setBrrr((n) => n + 1), 1500);
      // A newer count (or unmount) stops the count-up so it can't land on a stale number.
      return () => {
        cancelAnimationFrame(frame);
        window.clearTimeout(brrrTimer);
      };
    }

    setShown(real);
    if (milestoneFor(real) !== milestoneFor(before) && real > before) setBrrr((n) => n + 1);
  }, [real]);

  // Confetti burst out of the card.
  useEffect(() => {
    if (!brrr || !card.current || prefersReducedMotion()) return;
    const host = card.current;
    const bits: HTMLElement[] = [];
    for (let i = 0; i < 46; i++) {
      const b = document.createElement('i');
      b.className = 'sc-confetti';
      const angle = Math.random() * Math.PI * 2;
      const dist = 70 + Math.random() * 130;
      b.style.setProperty('--x', `${Math.cos(angle) * dist}px`);
      b.style.setProperty('--y', `${Math.sin(angle) * dist - 60}px`);
      b.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
      b.style.background = CONFETTI[i % CONFETTI.length];
      b.style.animationDelay = `${Math.random() * 120}ms`;
      host.appendChild(b);
      bits.push(b);
    }
    const id = window.setTimeout(() => bits.forEach((b) => b.remove()), 1600);
    return () => {
      window.clearTimeout(id);
      bits.forEach((b) => b.remove());
    };
  }, [brrr]);

  const club = real !== null ? milestoneFor(real) : null;
  const next = real !== null ? nextMilestone(real) : SUB_MILESTONE_START;
  const base = club ?? 0;
  const progress = real !== null ? Math.min(1, (real - base) / (next - base)) : 0;
  const digits = shown.toLocaleString('en-US');

  return (
    <a
      ref={card}
      key={brrr /* remount the shake animation each brrr */}
      className={`lw lw-link subs ${club ? 'in-club' : ''} ${brrr ? 'brrr' : ''}`}
      href={ok?.url ?? SOCIAL_LINKS.youtube}
      target="_blank"
      rel="noopener noreferrer"
    >
      <div className="lw-head">
        <span className="lw-who">{t('youtube subs')}</span>
        {club && <span className="lw-right sc-club">🎉 {t('{n} club', { n: club })}</span>}
      </div>

      {data === null && <p className="lw-muted">{t('counting...')}</p>}
      {(data === 'error' || (data && !data.ok)) && (
        <p className="lw-muted">{t('sub count unavailable')}</p>
      )}
      {ok && ok.hidden && <p className="lw-muted">{t('sub count is hidden')}</p>}

      {ok && !ok.hidden && (
        <>
          <div className="lw-big sc-num" aria-label={t('{n} subscribers', { n: real ?? 0 })}>
            {digits.split('').map((d, i) => <Digit key={digits.length - i} d={d} />)}
          </div>
          <div className="sc-bar" aria-hidden="true">
            <span style={{ width: `${progress * 100}%` }} />
          </div>
          <span className="lw-mono">
            {t('{left} to {next}', { left: Math.max(0, next - (real ?? 0)), next })}
          </span>
        </>
      )}

      <style>{`
        .subs { display: block; overflow: visible; }
        .sc-num { display: flex; height: 1.1em; overflow: hidden; }
        .sc-digit { display: inline-block; height: 1.1em; overflow: hidden; }
        .sc-strip {
          display: flex;
          flex-direction: column;
          transition: transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
        }
        .sc-strip span, .sc-sep { height: 1.1em; line-height: 1.1em; }
        .sc-bar {
          height: 4px;
          border-radius: 99px;
          background: var(--color-border);
          margin: 0.55rem 0 0.35rem;
          overflow: hidden;
        }
        .sc-bar span {
          display: block;
          height: 100%;
          border-radius: inherit;
          background: linear-gradient(90deg, #ff0033, var(--color-accent));
          transition: width 0.8s ease;
        }
        .sc-club {
          font-family: var(--font-mono);
          font-size: 0.68rem;
          padding: 0.1rem 0.45rem;
          border-radius: 999px;
          color: #ff0033;
          border: 1px solid color-mix(in oklab, #ff0033 50%, var(--color-border));
        }
        .subs.in-club { border-color: color-mix(in oklab, #ff0033 35%, var(--color-border)); }
        .subs.brrr { animation: sc-brrr 0.09s linear 10, sc-glow 1.6s ease-out; }
        @keyframes sc-brrr {
          0% { transform: translate(0, 0) rotate(0); }
          25% { transform: translate(-2px, 1px) rotate(-0.6deg); }
          50% { transform: translate(2px, -1px) rotate(0.6deg); }
          75% { transform: translate(-1px, -1px) rotate(-0.3deg); }
          100% { transform: translate(0, 0) rotate(0); }
        }
        @keyframes sc-glow {
          0% { box-shadow: 0 0 0 0 #ff003300; }
          20% { box-shadow: 0 0 32px 4px #ff003388; }
          100% { box-shadow: 0 0 0 0 #ff003300; }
        }
        .sc-confetti {
          position: absolute;
          left: 50%;
          top: 45%;
          width: 7px;
          height: 10px;
          border-radius: 2px;
          pointer-events: none;
          z-index: 5;
          animation: sc-pop 1.3s cubic-bezier(0.1, 0.7, 0.3, 1) forwards;
        }
        @keyframes sc-pop {
          0% { transform: translate(0, 0) rotate(0); opacity: 1; }
          70% { opacity: 1; }
          100% { transform: translate(var(--x), calc(var(--y) + 90px)) rotate(var(--r)); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .sc-strip, .sc-bar span { transition: none; }
          .subs.brrr { animation: none; }
        }
      `}</style>
    </a>
  );
}
