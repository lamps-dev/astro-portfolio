import { useEffect, useState } from 'react';

/**
 * Polls a JSON endpoint. Pauses while the tab is hidden (no point burning
 * API quota for a background tab) and refetches as soon as it's visible.
 */
export function usePoll<T>(url: string, intervalMs: number): T | null | 'error' {
  const [data, setData] = useState<T | null | 'error'>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let latest = 0;

    const load = async () => {
      // Only the newest request may write, so a slow older poll can't
      // overwrite a fresher answer.
      const id = ++latest;
      const current = () => !cancelled && id === latest;
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json()) as T;
        if (current()) setData(json);
      } catch {
        if (current()) setData((prev) => (prev && prev !== 'error' ? prev : 'error'));
      }
    };
    const schedule = () => {
      window.clearInterval(timer);
      if (document.visibilityState === 'visible') timer = window.setInterval(load, intervalMs);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
      schedule();
    };

    load();
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [url, intervalMs]);

  return data;
}

/** "3d 4h", "5h 12m", "42m", "30s" */
export function formatSpan(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
