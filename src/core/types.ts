/**
 * The shapes every sports app's server returns and its web app reads. A league adds its own fields
 * to `Game` (MLB's hits and errors, college football's rankings) by extending it: the server stores
 * anything beyond these fields as JSON and spreads it back onto the game when reading.
 */
import type { WatchBroadcast } from './watch';

export type GameState = 'pre' | 'in' | 'post';

/** Who a broadcast is for: the whole country, or the home or away team's market. */
export type BroadcastScope = WatchBroadcast['scope'];

export interface Broadcast extends WatchBroadcast {
  kind: 'tv' | 'streaming';
}

/** A sportsbook's prices for one side. Prices are American ("-110", "+145"); null when not offered. */
export interface OddsSide {
  /** The spread ("-3.5"), and its price. */
  line: string | null;
  linePrice: string | null;
  moneyline: string | null;
}

/** A game's odds before it starts: the last seen once it has, the closing line once it is over. */
export interface Odds {
  /** "DraftKings". */
  book: string;
  /** The favourite in short, as the sport quotes it: "BUF -3" (spread), "NJ -205" (moneyline). */
  favorite: string | null;
  home: OddsSide;
  away: OddsSide;
  /** The moneyline on a draw, for sports that have one. */
  draw: string | null;
  total: number | null;
  over: string | null;
  under: string | null;
}

export interface Game {
  id: string;
  season: number;
  /** 1 preseason, 2 regular season, 3 postseason (ESPN's numbering; the NBA's play-in is 5). */
  seasonType: number;
  /** The week, for leagues scheduled by week (NFL, college football). Absent for leagues scheduled by day. */
  week?: number;
  /** ISO start time, UTC. */
  start: string;
  /** The day it belongs to (Eastern date), YYYY-MM-DD. */
  day: string;
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  state: GameState;
  /** The source's status line: "Final", "Q3 5:42", "Top 7th", "Postponed". */
  detail: string;
  /** Score per period (quarter, inning, half), home and away. */
  homeLines: number[];
  awayLines: number[];
  homeRecord: string | null;
  awayRecord: string | null;
  venue: string | null;
  /** The stadium's city ("Austin, TX"). */
  place?: string | null;
  broadcasts: Broadcast[];
  /** The source's note on the game ("NBA Cup - Semifinals", "ALDS - Game 1"); null for most games. */
  note: string | null;
  /** YouTube video id of the game's highlights, once posted. */
  highlight: string | null;
  /** Pregame odds, when there were any (see Odds). */
  odds?: Odds;
  /** Who won a final the score doesn't settle (a penalty shootout), when the source says. */
  winner?: string;
}

/** The fields every game has; anything else on a league's game is stored as its extras. */
export const GAME_FIELDS = [
  'id', 'season', 'seasonType', 'week', 'start', 'day', 'home', 'away', 'homeScore', 'awayScore', 'state', 'detail',
  'homeLines', 'awayLines', 'homeRecord', 'awayRecord', 'venue', 'place', 'broadcasts', 'note', 'highlight', 'odds',
] as const;

export interface Highlight {
  videoId: string;
  kind: 'full' | 'extended';
  title: string;
}

/** One player's line in one game. `stats` follows its group's `labels`. */
export interface PlayerLine {
  id: string;
  name: string;
  short: string;
  jersey: string;
  pos: string;
  starter: boolean;
  /** Didn't play; `reason` says why ("COACH'S DECISION", "INJURY"). */
  dnp: boolean;
  reason: string | null;
  stats: string[];
}

/** Player lines that share columns: one group in basketball; batting and pitching; passing, rushing … */
export interface PlayerGroup {
  name: string;
  labels: string[];
  players: PlayerLine[];
  /** The totals row under the lines, in `labels` order (empty when the source has none). */
  totals: string[];
}

/** One team's box for one game. Team stats as displayed ("39-89", "44"); grouped ones are "batting.hits". */
export interface TeamBox {
  team: string;
  stats: Record<string, string>;
  groups: PlayerGroup[];
}

export type GameDetail<G extends Game = Game> = G & { box: TeamBox[]; highlights: Highlight[] };

/** Every league's standings row has these; the rest (wins, points, games back …) is the league's own. */
export interface StandingBase {
  team: string;
  /** The source's seed within the row's group, tiebreakers included. Rows are returned in seed order. */
  seed: number;
}

export interface StandingsResponse<S extends StandingBase = StandingBase> {
  /** The day the snapshot was taken (Eastern), or null before the first one. */
  day: string | null;
  rows: S[];
}

export interface DayResponse<G extends Game = Game> {
  day: string;
  games: G[];
  /** On a day with no games: the next day that has some, or null at the end of the stored schedule. */
  nextDay: string | null;
  /** On a day with no games and none after it (the offseason): the last day that had some. */
  lastDay?: string | null;
}

/** A week of a league scheduled by week. ESPN numbers weeks per season type (2 regular, 3 postseason). */
export interface WeekRef {
  seasonType: number;
  week: number;
}

export interface WeekResponse<G extends Game = Game> {
  season: number;
  seasonType: number;
  week: number;
  games: G[];
  /** Teams with no game this week. */
  byes: string[];
  /** The week the site opens on. */
  current: WeekRef;
}

export interface TeamGamesResponse<G extends Game = Game> {
  team: string;
  season: number;
  games: G[];
  /** This team's box stats per game id, when the league asks for them. */
  stats?: Record<string, Record<string, string>>;
}

/** A season's postseason: its games and the standings its seeds come from. */
export interface PostseasonResponse<G extends Game = Game, S extends StandingBase = StandingBase> {
  season: number;
  /** The season under way now. */
  current: number;
  /** Seasons with postseason games stored, newest first. */
  seasons: number[];
  games: G[];
  standings: S[];
}

/** What a league's team list has at least. `market` is the TV market blackouts follow. */
export interface TeamBase {
  abbr: string;
  espnId: string;
  city: string;
  name: string;
  market: string;
}

/**
 * A highlight video matched to a game by its title. `teams` in either order; the game is found by
 * `day` if given, else by `week`, else as the pair's latest game that started in the four days
 * before the upload. `game` picks the nth game of a doubleheader.
 */
export interface HighlightMatch {
  teams: [string, string];
  kind: 'full' | 'extended';
  day?: string;
  week?: { season: number; seasonType: number; week: number };
  game?: number;
}

export interface StatusResponse {
  /** When games were last fetched from the source (ISO), or null if they never were. */
  updatedAt: string | null;
}
