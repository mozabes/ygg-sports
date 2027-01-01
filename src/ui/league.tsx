/**
 * What the shared pages need to know about a league: its teams, where its games are on, how its
 * scores and box scores read, how its standings split, and its words. Each app builds one of these
 * (its "custom data functions") and the shared pages do the rest.
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { BracketSpec } from '../core/bracket';
import type { Game, Highlight, PlayerGroup, PlayerLine, StandingBase } from '../core/types';
import type { WatchPrefs, WatchResult } from '../core/watch';
import type { Weeks } from '../core/weeks';
import { BASE } from '../web/base';
import type { createPrefs } from '../web/prefs';
import type { createTheme } from '../web/theme';

export interface UiTeam {
  abbr: string;
  city: string;
  name: string;
}

export interface Service<S extends string = string> {
  id: S;
  label: string;
  help: string;
}

/** A standings table: a division, a conference, a wild-card race. */
export interface StandingsTable<S> {
  title?: string;
  rows: S[];
  /** Heavy rule after this many rows (the playoff line). */
  cut?: number;
  /** Dashed rule after this many rows (the play-in line). */
  dashed?: number;
  /** Anything a column needs from its table: the leader to count games back from. */
  gb?: (row: S) => string;
}

export interface StandingsSection<S> {
  /** "American League", "East". */
  title?: string;
  tables: StandingsTable<S>[];
}

export interface StandingsColumn<S> {
  label: string;
  value(row: S, table: StandingsTable<S>): ReactNode;
  /** Bold: the column the table is ranked by (points). */
  strong?: boolean;
}

export interface StandingsConfig<S> {
  /** Views to toggle between ("Division", "Wild card"); none for one view. */
  views?: { id: string; label: string }[];
  /** The page for a view: sections of tables. */
  sections(rows: S[], view: string): StandingsSection<S>[];
  columns: StandingsColumn<S>[];
  /** A rank before the logo: the row's seed, or its place in the table. */
  rank?: 'seed' | 'place';
  /** For long names or many columns: tighter cells, and on a phone the abbreviation in place of the name. */
  compact?: boolean;
  /** How the team is named in a row. */
  teamLabel?: 'city' | 'name';
  /** A mark after the team (a clinch letter). */
  badge?(row: S): ReactNode;
  /** Side by side above this width (NBA's two conferences), else stacked. */
  minSectionWidth?: string;
  /** The legend under the tables. */
  footnote(view: string): ReactNode;
  /** The Team page's line under the name: "18–5 · 2nd in the East · W3" (or just "East" before standings). */
  teamSummary(abbr: string, row: S | undefined, rows: S[]): string;
}

export interface UiLeague<G extends Game = Game, S extends StandingBase = StandingBase, Svc extends string = string> {
  /** "ygg-nba". */
  id: string;
  /** "NBA": the wordmark and copy. */
  name: string;
  /** Who posts the highlights, in a sentence: "the NBA", "MLB". */
  highlightsFrom: string;
  schedule: 'day' | 'week';
  weeks?: Weeks;
  teams: readonly UiTeam[];
  /** Team list sections on Settings, in order: [{ label: 'East', teams: [...] }]. */
  teamGroups: { label: string; teams: readonly UiTeam[] }[];
  seasonFor(day: string): number;
  seasonLabel(season: number): string;
  /** A team's logo files; default /logos/<ABBR>.webp and -dark.webp. */
  logo?(abbr: string): { src: string; darkSrc?: string };

  /** The words for nearby days: { today: 'Tonight', yesterday: 'Last night', tomorrow: 'Tomorrow' }. */
  days: { today: string; yesterday: string; tomorrow: string };
  /**
   * Which days show the day before and after under the main slate: 'always' (titled by weekday)
   * or 'today' (yesterday's results and tomorrow's slate on today only).
   */
  neighbors: 'always' | 'today';
  /** Shown on today when no games are anywhere near: how last season ended. */
  offseason?: ReactNode;

  /** The playoff bracket, for leagues with one: shown at `path` (default /playoffs). */
  bracket?: {
    spec: BracketSpec<G, S>;
    /** "/playoffs", "/postseason". */
    path?: string;
    /** "Playoffs", "Postseason", "The Playoff". */
    title: string;
    /** Under the bracket: how it works ("Sixteen teams, best of seven …"). */
    note?: ReactNode;
  };

  watch: {
    resolve(game: G, prefs: WatchPrefs<Svc>): WatchResult<Svc>;
    services: readonly Service<Svc>[];
    /** TV markets for the settings picker; none for leagues without blackouts. */
    markets: readonly string[];
    /** Help under the market picker. */
    marketHelp: string;
    /** The service a broadcaster's name is on, for the Broadcasts list ("unknown" if not). */
    classify(name: string): { services: Svc[]; known: boolean };
    serviceLabel(id: Svc): string;
    /** When listings tend to appear: "Broadcasters are usually posted the day before or the day of the game." */
    postedHint: string;
  };
  prefs: ReturnType<typeof createPrefs<Svc>>;
  theme: Pick<ReturnType<typeof createTheme>, 'isDark' | 'applyTheme' | 'useTheme'>;

  game: {
    /** A mark before a team's abbreviation in a game ("#5" for a ranked college team); nothing if none. */
    rank?(g: G, abbr: string): string | null;
    /** A short tag for special games ("NBA Cup", "ALDS - Game 1"); null for ordinary ones. */
    tag?(g: G): string | null;
    /** Line score columns: at least `min`, named by `name`. */
    periods: { min: number; name(i: number, total: number, g: G): string };
    /** Columns after the periods; default a total. MLB: R H E. */
    lineTotals?: { label: string; value(g: G, side: 'home' | 'away'): ReactNode; strong?: boolean }[];
    /** A period cell with no score: default "–". MLB: "X" for a home team that didn't bat in the 9th. */
    emptyPeriod?(g: G, side: 'home' | 'away', i: number): string;
    /** Team stats compared on the game page, in order. */
    boxStats: readonly { key: string; label: string; lowerIsBetter?: boolean }[];
    /** Player columns shown for a group, as [source label, header]; default every label. */
    playerColumns?(group: PlayerGroup): [string, string][];
    /** A dashed rule between starters and the bench. */
    splitStarters?: boolean;
    /** A class for a player's row (MLB indents substitutes). */
    playerRowClass?(group: PlayerGroup, p: PlayerLine): string | undefined;
    /** A finished game's result in a team's log, from that team's side: default W, L or T. Hockey: OTL, SOL. */
    result?(g: G, us: number, them: number): string;
    /** A highlight button's label. */
    highlightLabel(h: Highlight): string;
    /** Whether YouTube lets this league's videos play here; if not, the thumbnail links out. */
    embed?: boolean;
    /** The note over a thumbnail that can't play here. */
    embedNote?: string;
  };

  standings: StandingsConfig<S>;

  about: {
    /** Where the data comes from, as a sentence or two. */
    sources: string;
  };
}

const LeagueContext = createContext<UiLeague | null>(null);
const BaseContext = createContext(BASE);

/** `base` is the league's folder when its pieces are used outside its own app: "/nba/" on ygg-sports' front page. */
export function LeagueProvider({ league, base = BASE, children }: { league: UiLeague<any, any, any>; base?: string; children: ReactNode }) {
  return (
    <BaseContext.Provider value={base}>
      <LeagueContext.Provider value={league}>{children}</LeagueContext.Provider>
    </BaseContext.Provider>
  );
}

/** The folder the league's own files (logos) are in. */
export const useBase = () => useContext(BaseContext);

/** The app's league. Pages are typed loosely; the league's own functions know their game and row types. */
export function useLeague<G extends Game = Game, S extends StandingBase = StandingBase, Svc extends string = string>(): UiLeague<G, S, Svc> {
  const l = useContext(LeagueContext);
  if (!l) throw new Error('useLeague: wrap the app in <SportsApp> or <LeagueProvider>');
  return l as unknown as UiLeague<G, S, Svc>;
}
