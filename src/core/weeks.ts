import type { WeekRef } from './types';

/** One week of a league's season, as the league names it. */
export interface WeekDef extends WeekRef {
  /** "Week 14", "Wild Card", "Bowls". */
  name: string;
  /** For buttons: "Wk 14", "Wild Card". */
  short: string;
  /** For URLs: "14", "wild-card". */
  slug: string;
}

/** The week helpers for a league scheduled by week, from its list of weeks in order. */
export function createWeeks(all: readonly WeekDef[]) {
  const idx = (w: WeekRef) => all.findIndex((x) => x.seasonType === w.seasonType && x.week === w.week);
  const def = (w: WeekRef): WeekDef | undefined => all[idx(w)];
  const sameWeek = (a: WeekRef, b: WeekRef) => a.seasonType === b.seasonType && a.week === b.week;
  return {
    ALL_WEEKS: all,
    sameWeek,
    prevWeek: (w: WeekRef): WeekRef | null => all[idx(w) - 1] ?? null,
    nextWeek: (w: WeekRef): WeekRef | null => {
      const i = idx(w);
      return i < 0 ? null : (all[i + 1] ?? null);
    },
    weekName: (w: WeekRef): string => def(w)?.name ?? `Week ${w.week}`,
    weekShort: (w: WeekRef): string => def(w)?.short ?? `Wk ${w.week}`,
    weekSlug: (w: WeekRef): string => def(w)?.slug ?? `${w.seasonType}-${w.week}`,
    parseWeekSlug: (s: string): WeekRef | null => {
      const d = all.find((x) => x.slug === s);
      return d ? { seasonType: d.seasonType, week: d.week } : null;
    },
  };
}

export type Weeks = ReturnType<typeof createWeeks>;

/** Regular-season weeks 1…n, named "Week 1" / "Wk 1" / "1". */
export const regularWeeks = (n: number): WeekDef[] =>
  Array.from({ length: n }, (_, i) => ({ seasonType: 2, week: i + 1, name: `Week ${i + 1}`, short: `Wk ${i + 1}`, slug: String(i + 1) }));
