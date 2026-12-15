import { describe, expect, it } from 'vitest';
import { bracketOrder, buildBracket, type BracketSpec } from './bracket';
import type { Game, StandingBase } from './types';

let id = 0;
function game(home: string, away: string, note: string, hs: number | null = null, as: number | null = null, day = '2026-04-20'): Game {
  id++;
  return {
    id: String(id), season: 2026, seasonType: 3, start: `${day}T23:00:00Z`, day, home, away, homeScore: hs, awayScore: as,
    state: hs === null ? 'pre' : 'post', detail: hs === null ? '' : 'Final', homeLines: [], awayLines: [], homeRecord: null,
    awayRecord: null, venue: null, broadcasts: [], note, highlight: null,
  };
}
/** A series `home` wins n–m, `home` hosting every game (enough for the tally). */
const series = (home: string, away: string, note: string, won: number, lost: number) => [
  ...Array.from({ length: won }, () => game(home, away, note, 3, 1)),
  ...Array.from({ length: lost }, () => game(home, away, note, 1, 3)),
];

interface Row extends StandingBase { side: string }
const rows = (side: string, teams: string[]): Row[] => teams.map((team, i) => ({ team, seed: i + 1, side }));
const names = (m: { teams: { team: string | null }[] }) => m.teams.map((s) => s.team);

const nba: BracketSpec<Game, Row> = {
  sides: ['East', 'West'],
  rounds: [{ name: 'First Round', bestOf: 7 }, { name: 'Semifinals', bestOf: 7 }, { name: 'Conference Finals', bestOf: 7 }],
  final: { name: 'Finals', bestOf: 7 },
  place: (g) => (g.note === 'Finals' ? 'final' : { side: g.note!.split(' ')[0]!, round: Number(g.note!.split(' ')[1]) }),
  entrants: (rs) => ({ East: rs.filter((r) => r.side === 'East').slice(0, 8), West: rs.filter((r) => r.side === 'West').slice(0, 8) }),
};
const EAST = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8'];
const WEST = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'];
const standings = [...rows('East', EAST), ...rows('West', WEST)];

describe('bracketOrder', () => {
  it('puts the top seeds furthest apart', () => {
    expect(bracketOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(bracketOrder(16).slice(0, 4)).toEqual([1, 16, 8, 9]);
  });
});

describe('buildBracket', () => {
  it('draws the bracket from the standings before the postseason', () => {
    const b = buildBracket(nba, [], standings);
    expect(b.projected).toBe(true);
    const east = b.sides[0]!;
    expect(east.rounds[0]!.map(names)).toEqual([['E1', 'E8'], ['E4', 'E5'], ['E2', 'E7'], ['E3', 'E6']]);
    expect(east.rounds[0]!.every((m) => m.status === 'projected')).toBe(true);
    expect(east.rounds[1]![0]!.teams[0].pending).toBe('Winner of E1 / E8');
    expect(b.final?.status).toBe('waiting');
  });

  it('counts series wins and sends winners on', () => {
    const games = [...series('E1', 'E8', 'East 0', 4, 1), ...series('E4', 'E5', 'East 0', 2, 4), ...series('E2', 'E7', 'East 0', 3, 1)];
    const east = buildBracket(nba, games, standings).sides[0]!;
    const first = east.rounds[0]![0]!;
    expect(first.teams.map((s) => s.wins)).toEqual([4, 1]);
    expect(first.winner).toBe('E1');
    expect(east.rounds[0]![2]!.status).toBe('underway');
    // E5 beat E4: the semifinal waits on nobody for its top half.
    expect(names(east.rounds[1]![0]!)).toEqual(['E1', 'E5']);
    expect(east.rounds[1]![1]!.teams.map((s) => s.pending)).toEqual(['Winner of E2 / E7', 'Winner of E3 / E6']);
  });

  it('places later rounds over the matchups that fed them, whatever the seeds', () => {
    // No standings: positions come only from the results.
    const games = [
      ...series('A', 'B', 'East 0', 4, 0), ...series('C', 'D', 'East 0', 4, 0), ...series('E', 'F', 'East 0', 4, 0), ...series('G', 'H', 'East 0', 4, 0),
      ...series('G', 'C', 'East 1', 4, 0), ...series('A', 'E', 'East 1', 4, 0), ...series('G', 'A', 'East 2', 4, 0),
    ];
    const east = buildBracket(nba, games).sides[0]!;
    const semis = east.rounds[1]!.map(names);
    const firsts = east.rounds[0]!.map(names);
    semis.forEach((pair, k) => {
      for (const t of pair) expect([...firsts[2 * k]!, ...firsts[2 * k + 1]!]).toContain(t);
    });
  });

  it('gives the top seeds byes in a six-team bracket', () => {
    const mlb: BracketSpec<Game, Row> = {
      sides: ['AL'],
      rounds: [{ name: 'Wild Card', bestOf: 3 }, { name: 'Division Series', bestOf: 5 }, { name: 'Championship Series', bestOf: 7 }],
      place: (g) => ({ side: 'AL', round: Number(g.note) }),
      entrants: (rs) => ({ AL: rs.slice(0, 6) }),
    };
    const b = buildBracket(mlb, series('A3', 'A6', '0', 2, 0), rows('AL', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']));
    const r0 = b.sides[0]!.rounds[0]!;
    expect(r0.map((m) => m.status)).toEqual(['bye', 'projected', 'bye', 'final']);
    expect(names(b.sides[0]!.rounds[1]![0]!)).toEqual(['A1', null]);
    expect(b.sides[0]!.rounds[1]![0]!.teams[1].pending).toBe('Winner of A4 / A5');
    expect(names(b.sides[0]!.rounds[1]![1]!)).toEqual(['A2', 'A3']);
  });

  it('seeds a single bracket from the games, with unknown teams waiting', () => {
    const rank: Record<string, number> = { UGA: 1, UTAH: 2, BYU: 8, IU: 9, TEX: 5, BOIS: 12 };
    const cfp: BracketSpec = {
      sides: [''],
      rounds: [{ name: 'First Round', bestOf: 1 }, { name: 'Quarterfinals', bestOf: 1 }, { name: 'Semifinals', bestOf: 1 }, { name: 'Final', bestOf: 1 }],
      place: (g) => ({ side: '', round: Number(g.note) }),
      seedFromGame: (_g, t) => rank[t] ?? null,
    };
    const b = buildBracket(cfp, [game('BYU', 'IU', '0', 24, 27), game('TEX', 'BOIS', '0'), game('UGA', 'TBD', '1'), game('UTAH', 'TBD', '1')]);
    const [r0, r1] = b.sides[0]!.rounds;
    // 1 v 16 (a bye) and 8 v 9 feed the first quarterfinal.
    expect(r0![0]!.status).toBe('bye');
    expect(names(r0![1]!)).toEqual(['BYU', 'IU']);
    expect(r1![0]!.teams.map((s) => s.team)).toEqual(['UGA', 'IU']);
    expect(r1![0]!.teams[1].seed).toBe(9);
    // UTAH (2) waits for nobody known yet in its quarterfinal's lower half.
    const utah = r1!.find((m) => m.teams.some((s) => s.team === 'UTAH'))!;
    expect(utah.teams[1].team).toBeNull();
  });

  it("doesn't guess a reseeding league's next opponents", () => {
    const nfl: BracketSpec<Game, Row> = {
      sides: ['AFC'],
      rounds: [{ name: 'Wild Card', bestOf: 1 }, { name: 'Divisional', bestOf: 1 }, { name: 'Conference', bestOf: 1 }],
      place: (g) => ({ side: 'AFC', round: Number(g.note) }),
      entrants: (rs) => ({ AFC: rs.slice(0, 7) }),
      reseed: true,
    };
    const b = buildBracket(nfl, [game('A4', 'A5', '0', 10, 20)], rows('AFC', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']));
    const div = b.sides[0]!.rounds[1]!;
    expect(names(div[0]!)).toEqual(['A1', null]);
    expect(div[0]!.teams[1].pending).toBe('Lowest seed left');
    expect(names(div[1]!)).toEqual([null, null]);
  });
});
