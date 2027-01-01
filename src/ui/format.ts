/** Dates, times and names as the pages show them. Days are Eastern calendar dates (YYYY-MM-DD). */
import { addDays, easternDay } from '../core/days';
import type { Game } from '../core/types';
import type { UiLeague } from './league';

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const zone = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' });
const longDay = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const shortDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' });

/** "7:00 PM" in the viewer's own zone. */
export const startTime = (iso: string) => time.format(new Date(iso));
/** "CST". */
export const zoneName = () => zone.formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? '';

/** YYYY-MM-DD as a calendar date (not shifted by the viewer's zone). */
const asDate = (day: string) => new Date(`${day}T12:00:00Z`);
/** "Saturday, December 12". */
export const formatLongDay = (day: string) => longDay.format(asDate(day));
/** "Dec 12". */
export const formatShortDay = (day: string) => shortDay.format(asDate(day));
/** "Sat". */
export const formatWeekday = (day: string) => weekday.format(asDate(day));
/** "Saturday". */
export const formatWeekdayLong = (day: string) => weekdayLong.format(asDate(day));

/** "Tonight", "Last night", "Tomorrow", or the long date. */
export function dayTitle(day: string, words: UiLeague['days']): string {
  const today = easternDay();
  if (day === today) return words.today;
  if (day === addDays(today, -1)) return words.yesterday;
  if (day === addDays(today, 1)) return words.tomorrow;
  return formatLongDay(day);
}

/** "Final", "Q3 5:42", "Postponed", or the start time. */
export function statusText(g: Game): string {
  if (g.state === 'pre') {
    if (/postpon|cancel|delay/i.test(g.detail)) return g.detail;
    // A day with no time yet: ESPN says TBD and parks the game at midnight Eastern.
    return /TBD/i.test(g.detail) ? 'Time TBD' : startTime(g.start);
  }
  return g.detail;
}

/** The winner of a finished game (a shootout's too), or null (not over, or a draw). */
export const winner = (g: Game): string | null =>
  g.winner ??
  (g.state === 'post' && g.homeScore !== null && g.awayScore !== null && g.homeScore !== g.awayScore
    ? g.homeScore > g.awayScore ? g.home : g.away
    : null);

/** "1st", "2nd", "3rd", "4th" … */
export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

/** "Boston Celtics" and "Celtics" for an abbreviation, from the league's teams. */
export function teamNames(league: Pick<UiLeague, 'teams'>) {
  const by = new Map(league.teams.map((t) => [t.abbr, t]));
  return {
    team: (abbr: string) => by.get(abbr),
    teamName: (abbr: string) => {
      const t = by.get(abbr);
      return t ? (t.city === t.name || !t.city ? t.name : `${t.city} ${t.name}`) : abbr;
    },
    shortName: (abbr: string) => by.get(abbr)?.name ?? abbr,
  };
}
