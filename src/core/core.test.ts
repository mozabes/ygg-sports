import { settle } from './settle';
import type { Game, Odds } from './types';
import { placeName, venueName } from './places';
import { describe, expect, it } from 'vitest';
import { addDays, easternDay, isDay } from './days';
import { isLive, isUpcoming } from './upcoming';
import { resolvePassWatch, resolveListedWatch, type PassRules } from './watch';

describe('days', () => {
  it('uses the Eastern date', () => {
    expect(easternDay('2026-12-10T03:30:00Z')).toBe('2026-12-09'); // 10:30 PM ET
    expect(easternDay('2026-12-10T05:30:00Z')).toBe('2026-12-10');
  });
  it('adds days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('checks day strings', () => {
    expect(isDay('2026-12-10')).toBe(true);
    expect(isDay('2026-13-10')).toBe(false);
    expect(isDay('12/10/2026')).toBe(false);
  });
});

describe('upcoming and live', () => {
  const now = new Date('2026-12-28T04:00:00Z'); // Dec 27, 11 PM ET
  it('never counts a past day as upcoming', () => {
    expect(isUpcoming({ state: 'pre', day: '2026-12-16' }, now)).toBe(false);
    expect(isUpcoming({ state: 'pre', day: '2026-12-27' }, now)).toBe(true);
    expect(isUpcoming({ state: 'pre', day: '2026-12-29' }, now)).toBe(true);
    expect(isUpcoming({ state: 'post', day: '2026-12-27' }, now)).toBe(false);
  });
  it('lets a late game run past midnight, but not for days', () => {
    expect(isLive({ state: 'in', day: '2026-12-26' }, now)).toBe(true);
    expect(isLive({ state: 'in', day: '2026-12-16' }, now)).toBe(false);
  });
});

type S = 'pass' | 'rsn' | 'cable';
const rules: PassRules<S> = {
  classify: (name) =>
    name === 'Pass' ? { services: ['pass'], exclusive: false, pass: true }
    : name === 'Cable' ? { services: ['cable'], exclusive: true }
    : name === 'National' ? { services: ['cable'], exclusive: false }
    : { services: ['rsn'], exclusive: false },
  teamsInMarket: (m) => (m === 'Boston' ? ['BOS'] : []),
  pass: 'pass',
  passLabel: 'The Pass',
  postseasonExclusive: true,
};
const game = (broadcasts: { name: string; scope: 'national' | 'home' | 'away' }[], seasonType = 2) => ({ home: 'BOS', away: 'NYR', broadcasts, seasonType });

describe('resolvePassWatch', () => {
  it('puts an out-of-market game on the package, skipping the package listed as a broadcast', () => {
    const r = resolvePassWatch(game([{ name: 'Pass', scope: 'national' }, { name: 'NESN', scope: 'home' }]), { market: null, services: ['pass'] }, rules);
    expect(r.status).toBe('watch');
    expect(r.options).toEqual([{ label: 'The Pass', service: 'pass', note: 'Out of market' }]);
  });
  it('blacks out a local game on the package', () => {
    const r = resolvePassWatch(game([{ name: 'NESN', scope: 'home' }]), { market: 'Boston', services: ['pass'] }, rules);
    expect(r.status).toBe('none');
    expect(r.elsewhere).toEqual(['NESN']);
    expect(r.note).toBe('Local to you, so it’s blacked out on The Pass.');
  });
  it('finds a local broadcast when you have it', () => {
    const r = resolvePassWatch(game([{ name: 'NESN', scope: 'home' }]), { market: 'Boston', services: ['rsn'] }, rules);
    expect(r.options[0]).toMatchObject({ label: 'NESN', note: 'Local' });
  });
  it('honours national exclusives and the postseason rule', () => {
    expect(resolvePassWatch(game([{ name: 'Cable', scope: 'national' }]), { market: null, services: ['pass'] }, rules).note).toBe('National exclusive on Cable.');
    expect(resolvePassWatch(game([{ name: 'NESN', scope: 'home' }], 3), { market: null, services: ['pass'] }, rules).status).toBe('none');
    expect(resolvePassWatch(game([{ name: 'National', scope: 'national' }]), { market: null, services: ['cable'] }, rules).note).toBe('National broadcast.');
  });
  it('says maybe when nothing is posted but the package would carry it', () => {
    expect(resolvePassWatch(game([]), { market: null, services: ['pass'] }, rules).status).toBe('maybe');
    expect(resolvePassWatch(game([]), { market: null, services: [] }, rules).status).toBe('none');
  });
});

describe('resolveListedWatch', () => {
  type S = 'apple' | 'tv';
  const rules = {
    classify: (name: string): { services: S[] } => ({ services: /apple/i.test(name) ? ['apple'] : /fox|fs1/i.test(name) ? ['tv'] : [] }),
    everyGame: { service: 'apple' as const, label: 'Apple TV' },
  };
  const game = (names: string[]) => ({ home: 'NE', away: 'CLT', broadcasts: names.map((name) => ({ name, scope: 'national' as const })) });

  it('offers each listed broadcast you can get', () => {
    const r = resolveListedWatch(game(['FOX', 'Apple TV']), { market: null, services: ['tv', 'apple'] }, rules);
    expect(r.status).toBe('watch');
    expect(r.options.map((o) => o.label)).toEqual(['FOX', 'Apple TV']);
  });
  it('falls back to the league-wide service', () => {
    const r = resolveListedWatch(game(['FS1']), { market: null, services: ['apple'] }, rules);
    expect(r.options.map((o) => o.label)).toEqual(['Apple TV']);
    expect(r.elsewhere).toEqual(['FS1']);
  });
  it('says maybe before listings when the league-wide service is on', () => {
    expect(resolveListedWatch(game([]), { market: null, services: ['apple'] }, rules).status).toBe('maybe');
    expect(resolveListedWatch(game([]), { market: null, services: ['tv'] }, rules).status).toBe('none');
  });
  it('says none when nothing you have carries it', () => {
    expect(resolveListedWatch(game(['FOX']), { market: null, services: [] }, { classify: rules.classify }).status).toBe('none');
  });
});

describe('places', () => {
  it('writes every league\'s address one way', () => {
    expect(placeName({ city: 'Austin', state: 'TX', country: 'USA' })).toBe('Austin, TX');
    expect(placeName({ city: 'Milwaukee', state: 'Wisconsin' })).toBe('Milwaukee, WI');
    expect(placeName({ city: 'Washington, District of Columbia', country: 'USA' })).toBe('Washington, DC');
    expect(placeName({ city: 'Charleston', state: 'West Virginia' })).toBe('Charleston, WV');
    expect(placeName({ city: 'Bayamon', country: 'Puerto Rico' })).toBe('Bayamon, Puerto Rico');
    expect(placeName({})).toBeNull();
  });
  it('names the stadium with its city when known', () => {
    expect(venueName({ venue: 'Rogers Place', place: 'Edmonton, AB' })).toBe('Rogers Place, Edmonton, AB');
    expect(venueName({ venue: 'Rogers Place', place: null })).toBe('Rogers Place');
  });
});

describe('settle', () => {
  const game = (awayScore: number | null, homeScore: number | null, detail = 'Final', state = 'post') => ({ awayScore, homeScore, detail, state }) as Game;
  const odds = (home: string, total: number, draw: string | null = null): Odds => ({
    book: '', favorite: null, draw, total, over: '-110', under: '-110',
    home: { line: home, linePrice: '-110', moneyline: '-200' },
    away: { line: home.startsWith('-') ? home.replace('-', '+') : home.replace('+', '-'), linePrice: '-110', moneyline: '+170' },
  });
  it('a favourite can win without covering', () =>
    expect(settle(game(27, 37), odds('-14', 56.5))).toEqual({ spread: { away: 'won', home: 'lost' }, moneyline: { away: 'lost', home: 'won', draw: null }, total: { over: 'won', under: 'lost' } }));
  it('landing on the number is a push', () =>
    expect(settle(game(20, 23), odds('-3', 43))).toMatchObject({ spread: { away: 'push', home: 'push' }, total: { over: 'push', under: 'push' } }));
  it('a tie pushes the moneyline, or pays the draw', () => {
    expect(settle(game(20, 20), odds('-3', 43))!.moneyline).toEqual({ away: 'push', home: 'push', draw: null });
    expect(settle(game(1, 1, 'FT'), odds('-0.5', 2.5, '+250'))!.moneyline).toEqual({ away: 'lost', home: 'lost', draw: 'won' });
  });
  it('soccer past 90 minutes: the draw won, the rest is unknown', () =>
    expect(settle(game(1, 2, 'AET'), odds('-0.5', 2.5, '+250'))).toEqual({ spread: { away: null, home: null }, moneyline: { away: 'lost', home: 'lost', draw: 'won' }, total: { over: null, under: null } }));
  it('nothing before the end or for a game not played', () => {
    expect(settle(game(3, 7, '2nd', 'in'), odds('-3', 43))).toBeNull();
    expect(settle(game(0, 0, 'Postponed'), odds('-3', 43))).toBeNull();
  });
});
