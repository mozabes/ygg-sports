/**
 * Playoff brackets from a season's postseason games. A league describes its bracket (sides, rounds,
 * series lengths, where a game goes, who the entrants are); `buildBracket` groups the games into
 * matchups, places them so each one sits between the two it was fed by, fills byes, and says who
 * waits for whom. Before the postseason it draws the bracket as it would be if the season ended today.
 */
import type { Game, StandingBase } from './types';

export interface BracketRound {
  name: string;
  /** Games in a series: 7 (basketball, hockey), 5, 3, or 1 for single games. */
  bestOf: number;
}

/** A team in the bracket. `pos` is its place in a standard bracket (1 = top seed), `seed` what's shown. */
export interface BracketEntrant {
  team: string;
  seed: number;
  pos?: number;
  /** Shown in place of the seed ("A1", "WC2"). */
  label?: string;
}

export interface BracketSpec<G extends Game = Game, S extends StandingBase = StandingBase> {
  /** One bracket each, side by side in the league ("East", "West"); one unnamed side for a single bracket. */
  sides: string[];
  /** Each side's rounds, first to last. */
  rounds: BracketRound[];
  /** The game between the sides' champions; leave out for a single bracket. */
  final?: BracketRound;
  /** Where a postseason game goes. null leaves it out (play-ins, bowls). */
  place(g: G): { side: string; round: number } | 'final' | null;
  /** Each side's entrants, from the standings. Drawn before the games exist; their seeds shown after. */
  entrants?(rows: S[]): Record<string, BracketEntrant[]>;
  /** A team's seed from the game itself, when the standings don't have it (college football's ranking). */
  seedFromGame?(g: G, team: string): number | null;
  /** The league reseeds after each round (the NFL): later opponents aren't known until a round ends. */
  reseed?: boolean;
}

export interface BracketSlot {
  /** null while unknown. */
  team: string | null;
  seed: number | null;
  label: string | null;
  /** "Winner of TTU / MIA", while unknown. */
  pending: string | null;
  /** Series wins, or the score of a single game. */
  wins: number | null;
  won: boolean;
  lost: boolean;
}

/** projected: drawn from the standings; waiting: a team or both not known yet; underway: a game played or on. */
export type MatchupStatus = 'projected' | 'waiting' | 'scheduled' | 'underway' | 'final' | 'bye';

export interface Matchup<G extends Game = Game> {
  key: string;
  side: string;
  /** Index into the side's rounds; `rounds.length` for the final. */
  round: number;
  bestOf: number;
  /** Top is the better seed. */
  teams: [BracketSlot, BracketSlot];
  games: G[];
  status: MatchupStatus;
  /** A game in it is on now. */
  live: boolean;
  winner: string | null;
}

export interface BracketSide<G extends Game = Game> {
  name: string;
  /** Per round, one matchup per slot (half as many each round). */
  rounds: Matchup<G>[][];
}

export interface Bracket<G extends Game = Game> {
  sides: BracketSide<G>[];
  final: Matchup<G> | null;
  roundNames: string[];
  finalName: string | null;
  /** True when no postseason game exists yet and the bracket is drawn from the standings. */
  projected: boolean;
  /** The league reseeds: a round's lines into the next mean nothing until that round's games are set. */
  reseed: boolean;
}

/** Bracket positions top to bottom: 1, 8, 4, 5, 2, 7, 3, 6 for eight. */
export function bracketOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((p) => [p, n + 1 - p]);
  }
  return order;
}

/** ESPN's placeholder for a team not yet known. */
const unknown = (t: string | null | undefined) => !t || t === 'TBD';

/** The winner of a game: its `winner` field (a shootout) or the score. */
export function gameWinner(g: Game): string | null {
  if (g.winner) return g.winner;
  if (g.state !== 'post' || g.homeScore === null || g.awayScore === null || g.homeScore === g.awayScore) return null;
  return g.homeScore > g.awayScore ? g.home : g.away;
}

export function buildBracket<G extends Game, S extends StandingBase>(spec: BracketSpec<G, S>, games: G[], rows: S[] = []): Bracket<G> {
  const depth = spec.rounds.length;
  const size = 2 ** depth;
  const order = bracketOrder(size);
  const entrants = spec.entrants?.(rows) ?? {};
  const placed = games.filter((g) => spec.place(g) !== null).sort((a, b) => a.start.localeCompare(b.start));
  const projected = placed.length === 0;

  // Seeds: the standings first, then the games.
  const info = new Map<string, BracketEntrant>();
  for (const list of Object.values(entrants)) for (const e of list) info.set(e.team, e);
  if (spec.seedFromGame)
    for (const g of placed)
      for (const t of [g.home, g.away]) {
        const s = spec.seedFromGame(g, t);
        if (!unknown(t) && s !== null && !info.has(t)) info.set(t, { team: t, seed: s });
      }
  const posOf = (t: string | null) => (t ? (info.get(t)?.pos ?? info.get(t)?.seed ?? null) : null);

  const slot = (team: string | null, wins: number | null = null): BracketSlot => ({
    team,
    seed: team ? (info.get(team)?.seed ?? null) : null,
    label: team ? (info.get(team)?.label ?? null) : null,
    pending: null,
    wins,
    won: false,
    lost: false,
  });

  // Games into matchups: same place, same pair.
  const matchups = new Map<string, Matchup<G>>();
  for (const g of placed) {
    const p = spec.place(g)!;
    const side = p === 'final' ? '' : p.side;
    const round = p === 'final' ? depth : p.round;
    const bestOf = (p === 'final' ? spec.final : spec.rounds[round])?.bestOf ?? 1;
    const pair = [g.home, g.away].map((t) => (unknown(t) ? 'TBD' : t)).sort();
    // Two unknown teams in a single game are their own matchup; a known pair is a series.
    const key = `${side}|${round}|${pair.includes('TBD') ? `${pair.join('-')}-${g.id}` : pair.join('-')}`;
    let m = matchups.get(key);
    if (!m) {
      const known = pair.filter((t) => t !== 'TBD');
      known.sort((a, b) => (posOf(a) ?? 99) - (posOf(b) ?? 99));
      m = { key, side, round, bestOf, teams: [slot(known[0] ?? null, 0), slot(known[1] ?? null, 0)], games: [], status: 'scheduled', live: false, winner: null };
      matchups.set(key, m);
    }
    m.games.push(g);
  }
  for (const m of matchups.values()) tally(m);

  const sides: BracketSide<G>[] = spec.sides.map((name) => {
    const rounds: (Matchup<G> | null)[][] = spec.rounds.map((_, r) => Array(2 ** (depth - 1 - r)).fill(null));
    const pool = [...matchups.values()].filter((m) => m.side === name && m.round < depth);
    const free = new Set(pool);
    const has = (m: Matchup<G>, t: string) => m.teams.some((s) => s.team === t);
    const put = (m: Matchup<G>, r: number, k: number) => {
      rounds[r]![k] = m;
      free.delete(m);
      if (r === 0) return;
      // Each team's path comes up from its half of the bracket: the half its seed sits in goes on top.
      const half = (t: string | null) => {
        const p = posOf(t);
        return p === null ? Infinity : order.indexOf(p);
      };
      const paths = [...m.teams].sort((x, y) => (half(x.team) === half(y.team) ? 0 : half(x.team) - half(y.team)));
      paths.forEach((s, i) => {
        if (!s.team || rounds[r - 1]![2 * k + i]) return;
        const feeder = [...free].find((f) => f.round === r - 1 && has(f, s.team!));
        if (feeder) put(feeder, r - 1, 2 * k + i);
        // No game the round before: the team had a bye.
        else if (r === 1) rounds[0]![2 * k + i] = bye(name, s.team);
      });
    };
    // Latest rounds first, so each matchup pulls in the ones that fed it.
    for (let r = depth - 1; r >= 0; r--) {
      for (const m of [...free].filter((f) => f.round === r)) {
        if (!free.has(m)) continue;
        const best = Math.min(...m.teams.map((s) => posOf(s.team) ?? Infinity));
        const want = Number.isFinite(best) ? Math.floor(order.indexOf(best) / 2 ** (r + 1)) : -1;
        const k = want >= 0 && !rounds[r]![want] ? want : rounds[r]!.findIndex((x) => x === null);
        if (k >= 0) put(m, r, k);
      }
    }

    // The rest of round one from the entrants: projected matchups and byes.
    const list = entrants[name] ?? [];
    const atPos = (p: number) => list.find((e) => (e.pos ?? e.seed) === p);
    if (list.length > 0)
      rounds[0]!.forEach((m, k) => {
        if (m) return;
        const [a, b] = [atPos(order[2 * k]!), atPos(order[2 * k + 1]!)];
        if (a && b) rounds[0]![k] = { key: `${name}|0|p${k}`, side: name, round: 0, bestOf: spec.rounds[0]!.bestOf, teams: [slot(a.team), slot(b.team)], games: [], status: 'projected', live: false, winner: null };
        else if (a || b) rounds[0]![k] = bye(name, (a ?? b)!.team);
      });

    // Later slots not yet played: who's through, and who's waiting on whom.
    for (let r = 1; r < depth; r++) {
      const before = rounds[r - 1]!;
      const done = before.every((f) => !f || f.winner);
      rounds[r]!.forEach((m, k) => {
        const [a, b] = [before[2 * k], before[2 * k + 1]];
        if (m) fillPending(m, a, b, done);
        else rounds[r]![k] = waiting(name, r, spec.rounds[r]!.bestOf, a, b, done, k);
      });
    }
    return { name, rounds: rounds.map((list, r) => list.map((m, k) => m ?? waiting(name, r, spec.rounds[r]!.bestOf, null, null, true, k))) };
  });

  let final: Matchup<G> | null = null;
  if (spec.final) {
    const champs = sides.map((s) => s.rounds[depth - 1]![0]!);
    final = [...matchups.values()].find((m) => m.round === depth) ?? waiting('', depth, spec.final.bestOf, champs[0] ?? null, champs[1] ?? null, true);
    fillPending(final, champs[0] ?? null, champs[1] ?? null, true);
  }

  return { sides, final, roundNames: spec.rounds.map((r) => r.name), finalName: spec.final?.name ?? null, projected, reseed: !!spec.reseed };

  function bye(side: string, team: string): Matchup<G> {
    return { key: `${side}|0|bye-${team}`, side, round: 0, bestOf: 0, teams: [slot(team), slot(null)], games: [], status: 'bye', live: false, winner: team };
  }

  /** Who comes out of a matchup: its winner, or the team with the bye. */
  function through(m: Matchup<G> | null | undefined): string | null {
    return m?.winner ?? null;
  }

  function pendingText(m: Matchup<G> | null | undefined): string | null {
    if (!m || m.status === 'bye') return null;
    const known = m.teams.map((s) => s.team).filter((t): t is string => !!t);
    if (known.length === 0) return null;
    return known.length === 2 ? `Winner of ${known.join(' / ')}` : `Winner of the ${known[0]} game`;
  }

  function waiting(side: string, round: number, bestOf: number, a: Matchup<G> | null | undefined, b: Matchup<G> | null | undefined, roundDone: boolean, k = 0): Matchup<G> {
    const m: Matchup<G> = { key: `${side}|${round}|w${k}-${a?.key ?? ''}-${b?.key ?? ''}`, side, round, bestOf, teams: [slot(null), slot(null)], games: [], status: 'waiting', live: false, winner: null };
    fillPending(m, a, b, roundDone);
    return m;
  }

  /** Puts the teams already through into an unplayed matchup; the rest wait on their feeder. */
  function fillPending(m: Matchup<G>, a: Matchup<G> | null | undefined, b: Matchup<G> | null | undefined, _roundDone: boolean) {
    if (m.games.length > 0 && m.teams.every((s) => s.team)) return;
    // A reseeding league doesn't know who meets whom until the round before ends and the games
    // are set: until then only a team with a bye is sure of its place.
    const blind = !!spec.reseed && m.games.length === 0;
    const feeders = [a, b].filter((f) => !blind || f?.status === 'bye');
    for (const t of feeders.map(through)) {
      if (!t || m.teams.some((s) => s.team === t)) continue;
      const empty = m.teams.findIndex((s) => !s.team);
      if (empty >= 0) m.teams[empty] = slot(t, m.games.length > 0 ? 0 : null);
    }
    // Better seed on top.
    if (m.teams[0].team && m.teams[1].team && (posOf(m.teams[1].team) ?? 99) < (posOf(m.teams[0].team) ?? 99)) m.teams.reverse();
    // An empty slot says which matchup it's waiting on.
    if (blind) {
      for (const s of m.teams) if (!s.team) s.pending = m.teams.some((x) => x.team) ? 'Lowest seed left' : null;
    } else {
      const open = [a, b].filter((f) => f && !f.winner);
      for (const s of m.teams) if (!s.team) s.pending = pendingText(open.shift());
    }
    if (m.games.length === 0 && m.status !== 'projected' && m.teams.some((s) => s.team)) m.status = 'waiting';
  }
}

/** Wins in a series (or the score of a single game), its status and winner. */
function tally<G extends Game>(m: Matchup<G>) {
  const [a, b] = m.teams;
  const single = m.bestOf <= 1 && m.games.length === 1;
  const g0 = m.games[0]!;
  if (single) {
    const score = (t: string | null) => (t === g0.home ? g0.homeScore : t === g0.away ? g0.awayScore : null);
    a.wins = g0.state === 'pre' ? null : score(a.team);
    b.wins = g0.state === 'pre' ? null : score(b.team);
  } else {
    for (const g of m.games) {
      const w = gameWinner(g);
      if (w && w === a.team) a.wins = (a.wins ?? 0) + 1;
      if (w && w === b.team) b.wins = (b.wins ?? 0) + 1;
    }
  }
  const need = Math.floor(m.bestOf / 2) + 1;
  const decided = single
    ? gameWinner(g0)
    : (a.wins ?? 0) >= need ? a.team : (b.wins ?? 0) >= need ? b.team
    // A series cut short or a format we don't know: the side ahead when every game is final.
    : m.games.every((g) => g.state === 'post') && m.games.length >= m.bestOf && a.wins !== b.wins ? ((a.wins ?? 0) > (b.wins ?? 0) ? a.team : b.team) : null;
  m.winner = decided && !unknown(decided) ? decided : null;
  if (m.winner) {
    for (const s of m.teams) {
      s.won = s.team === m.winner;
      s.lost = !s.won && !!s.team;
    }
  }
  m.live = m.games.some((g) => g.state === 'in');
  m.status = m.winner ? 'final' : m.live || m.games.some((g) => g.state === 'post') ? 'underway' : 'scheduled';
}
