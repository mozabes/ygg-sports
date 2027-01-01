/**
 * ESPN's public site JSON, for any league it covers. It is unofficial, has no SLA and can change
 * shape, so everything is parsed defensively here. A league passes its sport path, its team
 * lookup, and hooks for what is its own: extra game fields, group names, and its standings row.
 */
import { easternDay } from '../core/days';
import { placeName } from '../core/places';
import type { Broadcast, BroadcastScope, Game, GameState, Odds, OddsSide, PlayerGroup, PlayerLine, StandingBase, TeamBox, WeekRef } from '../core/types';

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped upstream JSON, narrowed below */
export type Json = any;

const BASE = 'https://site.api.espn.com/apis';
/** Where a finished game's odds are: the scoreboard drops them at the start. */
const CORE = 'https://sports.core.api.espn.com/v2';

export const num = (v: unknown): number | null => {
  const n = Number(v);
  return v === undefined || v === null || v === '' || Number.isNaN(n) ? null : n;
};

// A market that is closed for now says "OFF".
const price = (v: unknown) => (/^([+-]\d+|even)$/i.test(String(v ?? '')) ? String(v) : null);
const line = (v: unknown) => (/^([+-]?\d+(\.\d+)?|pk)$/i.test(String(v ?? '')) ? String(v) : null);
const anyOdds = (o: Odds): Odds | null => ((o.favorite ?? o.total ?? o.home.line ?? o.home.moneyline ?? o.away.moneyline) === null ? null : o);

/** The closing line from a game's own odds list, leaving out in-game ("Live Odds") entries. */
export function readClosingOdds(data: Json, home: string, away: string): Odds | null {
  const o = ((data.items ?? []) as Json[]).find((i) => i && !/live/i.test(String(i.provider?.name ?? '')));
  if (!o) return null;
  const side = (s: Json): OddsSide => ({
    line: line(s?.close?.pointSpread?.american),
    linePrice: price(s?.close?.spread?.american),
    moneyline: price(s?.close?.moneyLine?.american),
  });
  // "TB -250" uses ESPN's abbreviation, which isn't given here: the favourite's side says whose it is.
  const [name = '', ...rest] = String(o.details ?? '').split(' ');
  const ours = rest.length === 0 ? name : o.homeTeamOdds?.favorite ? home : o.awayTeamOdds?.favorite ? away : name;
  return anyOdds({
    book: String(o.provider?.name ?? ''),
    favorite: !name || /^off$/i.test(name) ? null : [ours, ...rest].join(' '),
    home: side(o.homeTeamOdds),
    away: side(o.awayTeamOdds),
    draw: price(o.close?.draw?.american),
    total: num(o.close?.total?.american) ?? num(o.overUnder),
    over: price(o.close?.over?.american),
    under: price(o.close?.under?.american),
  });
}

/** The first sportsbook's odds on a competition. `home` and `away` are our abbreviations. */
export function readOdds(comp: Json, home: string, away: string): Odds | null {
  const o = ((comp.odds ?? []) as Json[]).find(Boolean);
  if (!o) return null;
  const side = (k: 'home' | 'away'): OddsSide => ({
    line: line(o.pointSpread?.[k]?.close?.line),
    linePrice: price(o.pointSpread?.[k]?.close?.odds),
    moneyline: price(o.moneyline?.[k]?.close?.odds),
  });
  // "BUF -3" names the team by ESPN's abbreviation; use ours.
  const [name = '', ...rest] = String(o.details ?? '').split(' ');
  const espn = (k: 'home' | 'away') => comp.competitors?.find((c: Json) => c.homeAway === k)?.team?.abbreviation;
  const ours = name === espn('home') ? home : name === espn('away') ? away : name;
  return anyOdds({
    book: String(o.provider?.name ?? ''),
    favorite: !name || /^off$/i.test(name) ? null : [ours, ...rest].join(' '),
    home: side('home'),
    away: side('away'),
    draw: price(o.moneyline?.draw?.close?.odds),
    total: num(o.overUnder),
    over: price(o.total?.over?.close?.odds),
    under: price(o.total?.under?.close?.odds),
  });
}

/** A standings entry's stats, by name: `value` as a number (0 if missing), `shown` as displayed. */
export interface StatReader {
  value(name: string): number;
  shown(name: string): string;
  has(name: string): boolean;
}

export interface EspnOptions<G extends Game, S extends StandingBase> {
  /** "basketball/nba", "football/college-football". */
  sport: string;
  /** Identifies the app to ESPN: "ygg-nba/0.1 (personal schedule site)". */
  userAgent: string;
  /** Our abbreviation for an ESPN team id; undefined for teams we don't track (All-Star sides, FCS). */
  abbrFor(espnId: string): string | undefined;
  /**
   * Keep games against teams outside the league, by ESPN's abbreviation (college football's FBS
   * teams play FCS teams). Off by default: such games are skipped.
   */
  outsiders?: boolean;
  /** Added to every scoreboard request: "groups=80&limit=300" for FBS. */
  scoreboardQuery?: string;
  /**
   * ESPN's season type as 1 preseason, 2 regular season, 3 postseason, for leagues whose feed numbers
   * them otherwise (MLS gives every playoff round an id of its own). Default: the event's own.
   */
  seasonType?(ev: Json): number;
  /** The game's note ("Eastern Conference - Final"); default: the competition's first note. */
  note?(ev: Json, comp: Json): string | null;
  /** A league's own game fields, from the event, competition and the two competitors. */
  gameExtra?(ev: Json, comp: Json, home: Json, away: Json): Omit<G, keyof Game>;
  /** Display names for player stat groups, by the source's type ("batting" → "Batting"). */
  groupNames?: Record<string, string>;
  /** Added to the standings request: "level=3" for divisions. */
  standingsQuery?: string;
  /**
   * One standings row. `path` is the names of the groups above the entry, outermost first
   * (["American League", "AL East"]).
   */
  standingsRow(team: string, stat: StatReader, path: string[], entry: Json): S | null;
}

export interface WeekBoard<G> {
  games: G[];
  byes: string[];
  current: { season: number; seasonType: number; week: number };
}

export function createEspn<G extends Game, S extends StandingBase>(o: EspnOptions<G, S>) {
  const headers = { 'User-Agent': o.userAgent, Accept: 'application/json' };
  const sb = (q: string) => `/site/v2/sports/${o.sport}/scoreboard?${[q, o.scoreboardQuery].filter(Boolean).join('&')}`;

  async function get(path: string, base = BASE): Promise<Json> {
    const res = await fetch(`${base}${path}`, { headers, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`ESPN ${res.status} for ${path}`);
    return res.json();
  }

  function broadcasts(comp: Json): Broadcast[] {
    const geo: Json[] = comp.geoBroadcasts ?? [];
    if (geo.length > 0) {
      return geo
        .map((g): Broadcast | null => {
          const scope = String(g.market?.type ?? '').toLowerCase() as BroadcastScope;
          const name = String(g.media?.shortName ?? '').trim();
          const kind = String(g.type?.shortName ?? '').toLowerCase();
          // Radio ("ERADM" is ESPN Radio) isn't a way to watch.
          if (!name || kind === 'radio' || !['national', 'home', 'away'].includes(scope)) return null;
          return { scope, name, kind: kind === 'streaming' ? 'streaming' : 'tv' };
        })
        .filter((b): b is Broadcast => b !== null);
    }
    return ((comp.broadcasts ?? []) as Json[])
      .flatMap((b) => ((b.names ?? []) as string[]).map((name): Broadcast => ({ scope: b.market as BroadcastScope, name, kind: 'tv' })))
      .filter((b) => ['national', 'home', 'away'].includes(b.scope));
  }

  function toGame(ev: Json, weekNumber?: number): G | null {
    const comp = ev.competitions?.[0];
    if (!comp) return null;
    const side = (ha: 'home' | 'away') => comp.competitors?.find((c: Json) => c.homeAway === ha);
    const h = side('home');
    const a = side('away');
    const known = { home: o.abbrFor(String(h?.team?.id)), away: o.abbrFor(String(a?.team?.id)) };
    // A league team against an outsider (an FBS team's FCS opponent) is kept when the league allows it.
    const outside = (c: Json) => (o.outsiders && (known.home || known.away) ? String(c?.team?.abbreviation ?? '') || undefined : undefined);
    const home = known.home ?? outside(h);
    const away = known.away ?? outside(a);
    // All-Star games, exhibitions and teams the league doesn't track have no mapping: skip them.
    if (!home || !away) return null;
    const state = (ev.status?.type?.state ?? 'pre') as GameState;
    const lines = (c: Json) => ((c?.linescores ?? []) as Json[]).map((l) => num(l.value ?? l.displayValue) ?? 0);
    // Most sports call the overall record "total"; some "ytd".
    const record = (c: Json) => ((c?.records ?? []) as Json[]).find((r) => r.type === 'total' || r.type === 'ytd')?.summary ?? null;
    const start = new Date(ev.date).toISOString();
    const week = num(ev.week?.number) ?? weekNumber;
    const g: Game = {
      id: String(ev.id),
      season: Number(ev.season?.year),
      seasonType: o.seasonType?.(ev) ?? Number(ev.season?.type ?? 2),
      ...(week ? { week } : {}),
      start,
      day: easternDay(start),
      home,
      away,
      homeScore: state === 'pre' ? null : num(h?.score),
      awayScore: state === 'pre' ? null : num(a?.score),
      state,
      detail: String(ev.status?.type?.shortDetail ?? ev.status?.type?.description ?? ''),
      homeLines: lines(h),
      awayLines: lines(a),
      homeRecord: record(h),
      awayRecord: record(a),
      venue: comp.venue?.fullName ?? null,
      place: placeName(comp.venue?.address),
      broadcasts: broadcasts(comp),
      note: o.note ? o.note(ev, comp) : (((comp.notes ?? []) as Json[]).map((n) => String(n.headline ?? '')).find(Boolean) ?? null),
      highlight: null,
    };
    // Only before the start, so the stored odds stay the last pregame ones.
    const odds = state === 'pre' ? readOdds(comp, home, away) : null;
    // A level final the source still gives to one side (penalties): keep who won.
    const decided = g.state === 'post' && g.homeScore !== null && g.homeScore === g.awayScore
      ? (h?.winner === true ? home : a?.winner === true ? away : undefined) : undefined;
    return { ...g, ...(odds ? { odds } : {}), ...(decided ? { winner: decided } : {}), ...(o.gameExtra?.(ev, comp, h, a) ?? {}) } as G;
  }

  const events = (data: Json, week?: number) => ((data.events ?? []) as Json[]).map((e) => toGame(e, week)).filter((g): g is G => g !== null);

  function playerGroups(group: Json): PlayerGroup[] {
    return ((group?.statistics ?? []) as Json[])
      .map((g): PlayerGroup => {
        const type = String(g.type ?? g.name ?? '');
        return {
          name: o.groupNames?.[type] ?? String(g.text ?? g.type ?? g.name ?? ''),
          labels: ((g.labels ?? []) as unknown[]).map(String),
          totals: ((g.totals ?? []) as unknown[]).map(String),
          players: ((g.athletes ?? []) as Json[]).map(
            (a): PlayerLine => ({
              id: String(a.athlete?.id ?? ''),
              name: String(a.athlete?.displayName ?? ''),
              short: String(a.athlete?.shortName ?? a.athlete?.displayName ?? ''),
              jersey: String(a.athlete?.jersey ?? ''),
              pos: String(a.position?.abbreviation ?? a.athlete?.position?.abbreviation ?? ''),
              starter: Boolean(a.starter),
              dnp: Boolean(a.didNotPlay) || ((a.stats ?? []) as unknown[]).length === 0,
              reason: a.reason ? String(a.reason) : null,
              stats: ((a.stats ?? []) as unknown[]).map(String),
            }),
          ),
        };
      })
      .filter((g) => g.players.length > 0);
  }

  return {
    get,

    /** Every game on one Eastern day (YYYY-MM-DD). ESPN takes one date per request. */
    scoreboard: async (day: string): Promise<G[]> => events(await get(sb(`dates=${day.replaceAll('-', '')}`))),

    /** Every game of a month (YYYY-MM) in one request. ESPN answers a whole month, but not a range of days. */
    scoreboardMonth: async (month: string): Promise<G[]> => events(await get(sb(`dates=${month.replace('-', '')}&limit=1000`))),

    /** The current or next slate, as ESPN answers with no date: in the offseason, its next game day. */
    nextSlate: async (): Promise<G[]> => events(await get(sb(''))),

    /** One week of a league scheduled by week, its byes, and what ESPN calls the current week. No week: the current one. */
    async scoreboardWeek(season: number, w?: WeekRef): Promise<WeekBoard<G>> {
      const data = await get(sb(w && season ? `seasontype=${w.seasonType}&week=${w.week}&dates=${season}` : ''));
      const games = events(data, num(data.week?.number) ?? w?.week);
      const byes = ((data.week?.teamsOnBye ?? []) as Json[]).map((t) => o.abbrFor(String(t.id))).filter((x): x is string => !!x);
      return {
        games,
        byes,
        current: { season: Number(data.season?.year), seasonType: Number(data.season?.type), week: Number(data.week?.number) },
      };
    },

    /** A finished game's closing line, or null when none was posted. */
    async closingOdds(g: Pick<Game, 'id' | 'home' | 'away'>): Promise<Odds | null> {
      const [sport, league] = o.sport.split('/');
      const id = encodeURIComponent(g.id);
      return readClosingOdds(await get(`/sports/${sport}/leagues/${league}/events/${id}/competitions/${id}/odds`, CORE), g.home, g.away);
    },

    /** Team totals and every player's line for a game (final or in progress). */
    async teamBox(gameId: string): Promise<TeamBox[]> {
      const data = await get(`/site/v2/sports/${o.sport}/summary?event=${encodeURIComponent(gameId)}`);
      const groups = (data.boxscore?.players ?? []) as Json[];
      return ((data.boxscore?.teams ?? []) as Json[])
        .map((t): TeamBox | null => {
          const espnId = String(t.team?.id);
          // An outsider (see `outsiders`) goes by ESPN's abbreviation, as on the scoreboard.
          const team = o.abbrFor(espnId) ?? (o.outsiders ? String(t.team?.abbreviation ?? '') || undefined : undefined);
          if (!team) return null;
          const stats: Record<string, string> = {};
          for (const s of (t.statistics ?? []) as Json[]) {
            // Flat ("shotsTotal") or grouped ("batting" → hits, runs …, stored as "batting.hits").
            if (Array.isArray(s.stats)) for (const x of s.stats as Json[]) stats[`${s.name}.${x.name}`] = String(x.displayValue ?? '');
            else if (s.name) stats[s.name] = String(s.displayValue ?? '');
          }
          return { team, stats, groups: playerGroups(groups.find((p) => String(p.team?.id) === espnId)) };
        })
        .filter((b): b is TeamBox => b !== null);
    },

    /** Standings (a past season's final ones, given `season`): every entry under every group, as the league reads a row. */
    async standings(season?: number): Promise<S[]> {
      const q = [o.standingsQuery, season ? `season=${season}` : ''].filter(Boolean).join('&');
      const data = await get(`/v2/sports/${o.sport}/standings${q ? `?${q}` : ''}`);
      const rows: S[] = [];
      const walk = (node: Json, path: string[]) => {
        for (const e of (node.standings?.entries ?? []) as Json[]) {
          const team = o.abbrFor(String(e.team?.id));
          if (!team) continue;
          const all = (e.stats ?? []) as Json[];
          const find = (name: string) => all.find((s) => s.name === name) ?? all.find((s) => s.type === name);
          const stat: StatReader = {
            value: (name) => num(find(name)?.value) ?? 0,
            shown: (name) => String(find(name)?.displayValue ?? find(name)?.summary ?? ''),
            has: (name) => find(name) !== undefined,
          };
          const row = o.standingsRow(team, stat, path, e);
          if (row) rows.push(row);
        }
        for (const child of (node.children ?? []) as Json[]) walk(child, [...path, String(child.name ?? child.abbreviation ?? '')]);
      };
      walk(data, []);
      return rows;
    },
  };
}

export type Espn<G extends Game = Game, S extends StandingBase = StandingBase> = ReturnType<typeof createEspn<G, S>>;
