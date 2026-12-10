import { describe, expect, it } from 'vitest';
import { addDays, easternDay, isDay } from './days';
import { resolvePassWatch, type PassRules } from './watch';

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
