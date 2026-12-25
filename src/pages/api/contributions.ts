/*
 * /api/contributions
 *
 * The last year of GitHub contributions plus the streak worked out from it.
 *
 *   1. GitHub's GraphQL API, if GITHUB_TOKEN is set (GraphQL needs a token).
 *   2. Otherwise the HTML calendar github.com shows on public profiles. It's
 *      undocumented, so it could break whenever GitHub feels like it.
 *
 * Cached 15 minutes per instance.
 */
import type { APIRoute } from 'astro';
import { GITHUB_USERNAME } from '../../consts';
import { cached, fetchWithTimeout, json, serverEnv } from '../../lib/server-cache';

export const prerender = false;

/** `level` is GitHub's own 0 to 4 shade. */
export type Day = { date: string; count: number; level: number };
export type Contributions =
  | {
      ok: true;
      days: Day[];
      total: number;
      /** Days in a row up to today, or up to yesterday if today is still empty. */
      streak: number;
      longest: number;
      today: boolean;
    }
  | { ok: false; error: string };

const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

async function viaGraphql(token: string): Promise<Day[]> {
  const res = await fetchWithTimeout('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': GITHUB_USERNAME },
    body: JSON.stringify({
      query: `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
        weeks { contributionDays { date contributionCount contributionLevel } } } } } }`,
      variables: { login: GITHUB_USERNAME },
    }),
  });
  if (!res.ok) throw new Error(`github ${res.status}`);
  const weeks = (await res.json())?.data?.user?.contributionsCollection?.contributionCalendar?.weeks;
  if (!Array.isArray(weeks)) throw new Error('github: no calendar');
  return weeks.flatMap((w: any) =>
    w.contributionDays.map((d: any) => ({
      date: d.date,
      count: d.contributionCount,
      level: Math.max(0, LEVELS.indexOf(d.contributionLevel)),
    })),
  );
}

export function parseCalendar(html: string): Day[] {
  // Counts only exist in the tooltips, which point at their cell by id.
  const counts = new Map<string, number>();
  for (const [, id, text] of html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>([^<]*)</g)) {
    counts.set(id, parseInt(text.replace(/,/g, ''), 10) || 0);
  }
  const days: Day[] = [];
  for (const [cell] of html.matchAll(/<td[^>]*\bdata-date="[^>]*>/g)) {
    const date = cell.match(/data-date="([\d-]+)"/)?.[1];
    if (!date) continue;
    const level = Number(cell.match(/data-level="(\d)"/)?.[1] ?? 0);
    const id = cell.match(/\bid="([^"]+)"/)?.[1] ?? '';
    days.push({ date, level, count: counts.get(id) ?? level });
  }
  // The table is laid out by weekday, so put it back in date order.
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

async function viaHtml(): Promise<Day[]> {
  const res = await fetchWithTimeout(`https://github.com/users/${GITHUB_USERNAME}/contributions`, {
    headers: { 'User-Agent': GITHUB_USERNAME },
  });
  if (!res.ok) throw new Error(`github ${res.status}`);
  const days = parseCalendar(await res.text());
  if (!days.length) throw new Error('github: no calendar');
  return days;
}

export function summarize(days: Day[]): Contributions {
  let longest = 0;
  let run = 0;
  let beforeToday = 0;
  for (const day of days) {
    beforeToday = run;
    run = day.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const today = run > 0;
  return {
    ok: true,
    days,
    total: days.reduce((sum, d) => sum + d.count, 0),
    // The day isn't over, so an empty today doesn't break the streak yet.
    streak: today ? run : beforeToday,
    longest,
    today,
  };
}

export const GET: APIRoute = async () =>
  json(
    await cached<Contributions>('contributions', 15 * 60_000, async () => {
      const token = serverEnv('GITHUB_TOKEN');
      try {
        // An expired token shouldn't take the widget down with it.
        const days = token ? await viaGraphql(token).catch(viaHtml) : await viaHtml();
        return summarize(days);
      } catch {
        return { ok: false, error: 'fetch failed' };
      }
    }),
  );
