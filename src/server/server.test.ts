import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Game, StandingBase } from '../core/types';
import { shortCache } from './cache';
import { createEspn } from './espn';
import { createHighlightSync } from './highlights';
import { createQuota, QuotaError } from './quota';
import { createStore } from './store';
import { createUploadStore } from './uploads';
import { uploadsPlaylist } from './youtube';

afterEach(() => vi.unstubAllGlobals());

describe('quota', () => {
  it('counts units and stops at the budget or a block', () => {
    const q = createQuota(new DatabaseSync(':memory:'), 3);
    q.spend(2);
    expect(q.usageToday()).toMatchObject({ units: 2, blocked: false, budget: 3 });
    expect(() => q.spend(2)).toThrow(QuotaError);
    q.block();
    expect(() => q.spend(1)).toThrow(/paused/);
  });
});

describe('uploads', () => {
  it('stores each video once, oldest first', () => {
    const s = createUploadStore(new DatabaseSync(':memory:'));
    expect(s.save([{ videoId: 'b', title: 'B', published: '2026-12-02T00:00:00Z' }, { videoId: 'a', title: 'A', published: '2026-12-01T00:00:00Z' }])).toBe(2);
    expect(s.save([{ videoId: 'a', title: 'A', published: '2026-12-01T00:00:00Z' }])).toBe(0);
    expect(s.all().map((u) => u.videoId)).toEqual(['a', 'b']);
    expect(s.oldest()).toBe('2026-12-01T00:00:00Z');
  });
});

describe('highlight sync', () => {
  it('reads the public feed without a key', async () => {
    const xml = `<feed><entry><yt:videoId>v1</yt:videoId><title>A &amp; B</title><published>2026-12-09T05:00:00Z</published></entry></feed>`;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(xml)));
    const db = new DatabaseSync(':memory:');
    const uploads = createUploadStore(db);
    const sync = createHighlightSync({ channelId: 'UCabc', apiKey: null, quota: createQuota(db), uploads, matchStored: () => uploads.all().length, oldestMissingDay: () => null });
    expect(await sync.syncRecent()).toBe(1);
    expect(uploads.all()[0]).toEqual({ videoId: 'v1', title: 'A & B', published: '2026-12-09T05:00:00Z' });
  });
  it('falls back to the feed when the quota is used up', async () => {
    const fetch = vi.fn(async (_url: string) => new Response('<feed></feed>'));
    vi.stubGlobal('fetch', fetch);
    const db = new DatabaseSync(':memory:');
    const quota = createQuota(db, 0);
    const sync = createHighlightSync({ channelId: 'UCabc', apiKey: 'k', quota, uploads: createUploadStore(db), matchStored: () => 0, oldestMissingDay: () => null });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await sync.syncRecent();
    expect(String(fetch.mock.calls[0]?.[0])).toContain('feeds/videos.xml?channel_id=UCabc');
  });
  it('derives the uploads playlist', () => expect(uploadsPlaylist('UCabc')).toBe('UUabc'));
});

describe('shortCache', () => {
  it('shares one load per key while fresh, and falls back on failure', async () => {
    let calls = 0;
    const get = shortCache(async (k: string) => (calls++, k === 'bad' ? Promise.reject(new Error('x')) : k.toUpperCase()), 'fallback');
    expect(await get('a')).toBe('A');
    expect(await get('a')).toBe('A');
    expect(calls).toBe(1);
    expect(await get('bad')).toBe('fallback');
  });
});

describe('odds', () => {
  const event = (state: string, odds: unknown[]) => ({
    id: '1', date: '2026-12-20T18:00Z', season: { year: 2026, type: 2 }, status: { type: { state, shortDetail: '' } },
    competitions: [{
      competitors: [{ homeAway: 'home', team: { id: 'h', abbreviation: 'WSH' } }, { homeAway: 'away', team: { id: 'a', abbreviation: 'ATL' } }],
      odds,
    }],
  });
  const line = {
    provider: { name: 'DraftKings' }, details: 'WSH -5.5', overUnder: 41.5,
    pointSpread: { home: { close: { line: '-5.5', odds: '-110' } }, away: { close: { line: '+5.5', odds: 'OFF' } } },
    moneyline: { home: { close: { odds: '-240' } }, away: { close: { odds: '+198' } } },
    total: { over: { close: { odds: '-105' } }, under: { close: { odds: '-115' } } },
  };
  const espn = createEspn<Game, StandingBase>({ sport: 'x/y', userAgent: 't', abbrFor: (id) => ({ h: 'WAS', a: 'ATL' })[id], standingsRow: () => null });
  const read = (state: string, odds: unknown[]) => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ events: [event(state, odds)] })));
    return espn.scoreboard('2026-12-20');
  };

  it('reads the line under our team names, leaving out closed markets', async () => {
    const [g] = await read('pre', [line]);
    expect(g!.odds).toEqual({
      book: 'DraftKings', favorite: 'WAS -5.5', draw: null, total: 41.5, over: '-105', under: '-115',
      home: { line: '-5.5', linePrice: '-110', moneyline: '-240' }, away: { line: '+5.5', linePrice: null, moneyline: '+198' },
    });
    expect((await read('pre', [null]))[0]!.odds).toBeUndefined();
  });

  it('keeps the last pregame odds once the game starts', async () => {
    const store = createStore(':memory:');
    store.saveGames(await read('pre', [line]));
    store.saveGames(await read('in', [{ ...line, details: 'ATL -20.5' }]));
    expect(store.gameById('1')).toMatchObject({ state: 'in', odds: { favorite: 'WAS -5.5' } });
  });

  it('saves the closing line of a finished game once, not the in-game odds', async () => {
    const store = createStore(':memory:');
    store.saveGames(await read('post', []));
    const side = (favorite: boolean, spread: string, ml: string) => ({ favorite, close: { pointSpread: { american: spread }, spread: { american: '-110' }, moneyLine: { american: ml } } });
    const closing = {
      provider: { name: 'DraftKings' }, details: 'WSH -4.5', overUnder: 40.5, homeTeamOdds: side(true, '-4.5', '-200'), awayTeamOdds: side(false, '+4.5', '+170'),
      close: { over: { american: '-105' }, under: { american: '-115' }, total: { american: '40.5' } },
    };
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ items: [{ ...closing, provider: { name: 'DraftKings - Live Odds' }, details: 'ATL -20.5' }, closing] })));
    const [g] = store.gamesNeedingOdds(10);
    store.saveClosingOdds(g!.id, await espn.closingOdds(g!));
    expect(store.gameById('1')!.odds).toMatchObject({ favorite: 'WAS -4.5', total: 40.5, home: { line: '-4.5', moneyline: '-200' }, over: '-105' });
    expect(store.gamesNeedingOdds(10)).toEqual([]);
    // None posted: what was there stays.
    store.saveClosingOdds('1', null);
    expect(store.gameById('1')!.odds?.favorite).toBe('WAS -4.5');
  });
});

describe('places', () => {
  it('fills in a finished, frozen game once', () => {
    const store = createStore(':memory:');
    const g = { id: '1', season: 2026, seasonType: 2, start: '2026-12-01T00:00:00.000Z', day: '2026-11-30', home: 'A', away: 'B', homeScore: 1, awayScore: 0, state: 'post', detail: 'Final', homeLines: [], awayLines: [], homeRecord: null, awayRecord: null, venue: 'Rogers Place', broadcasts: [], note: null, highlight: null } as Game;
    store.saveGames([g, { ...g, id: '2' }]);
    store.saveBox('1', []);
    store.savePlaces([{ ...g, place: 'Edmonton, AB' }], g);
    expect(store.gameById('1')!.place).toBe('Edmonton, AB');
    const next = store.gameNeedingPlace()!;
    expect(next.id).toBe('2');
    store.savePlaces([], next);
    expect(store.gameNeedingPlace()).toBeNull();
  });
});

describe('unfinished games', () => {
  it('finds the past days and weeks to fetch again', () => {
    const s = createStore(':memory:');
    const g: Game = {
      id: '1', season: 2027, seasonType: 2, week: 6, start: '2026-12-17T01:00:00Z', day: '2026-12-16', home: 'OKC', away: 'SAC', homeScore: null, awayScore: null,
      state: 'pre', detail: '', homeLines: [], awayLines: [], homeRecord: null, awayRecord: null, venue: null, broadcasts: [], note: null, highlight: null,
    };
    s.saveGames([g, { ...g, id: '2' }, { ...g, id: '3', day: '2026-12-15', week: 5, state: 'post' }, { ...g, id: '4', day: '2026-12-26', week: 7 }]);
    expect(s.unfinishedDays('2026-12-26')).toEqual(['2026-12-16']);
    expect(s.unfinishedWeeks('2026-12-26')).toEqual([{ season: 2027, seasonType: 2, week: 6 }]);
    s.saveGames([{ ...g, state: 'post' }, { ...g, id: '2', state: 'post' }]);
    expect(s.unfinishedDays('2026-12-26')).toEqual([]);
  });
});

describe('status', () => {
  it('says when a game was last saved', () => {
    const s = createStore(':memory:');
    expect(s.lastSavedAt()).toBeNull();
    const g: Game = {
      id: '1', season: 2026, seasonType: 2, start: '2026-12-19T00:00:00Z', day: '2026-12-18', home: 'AAA', away: 'BBB', homeScore: null, awayScore: null,
      state: 'pre', detail: '', homeLines: [], awayLines: [], homeRecord: null, awayRecord: null, venue: null, broadcasts: [], note: null, highlight: null,
    };
    s.saveGames([g]);
    expect(Date.parse(s.lastSavedAt()!)).toBeGreaterThan(Date.now() - 60_000);
  });
});

describe('a season schedule', () => {
  const game = (id: string, day: string, state: Game['state'] = 'pre'): Game => ({
    id, season: 2027, seasonType: 2, start: `${day}T20:00:00.000Z`, day, home: 'BOS', away: 'NY', homeScore: null, awayScore: null, state, detail: '',
    homeLines: [], awayLines: [], homeRecord: null, awayRecord: null, venue: null, broadcasts: [], note: null, highlight: null,
  });
  it('drops games the source no longer lists, in that month and after that day only', () => {
    const s = createStore(':memory:');
    s.saveGames([game('past', '2027-02-01'), game('gone', '2027-02-10'), game('kept', '2027-02-11'), game('final', '2027-02-12', 'post'), game('march', '2027-03-01')]);
    s.dropUnlisted('2027-02', '2027-02-05', [game('kept', '2027-02-11')]);
    expect(['past', 'gone', 'kept', 'final', 'march'].filter((id) => s.gameById(id))).toEqual(['past', 'kept', 'final', 'march']);
  });
  it('asks for a month in one request', async () => {
    const fetch = vi.fn(async (_url: string) => new Response('{"events":[]}'));
    vi.stubGlobal('fetch', fetch);
    const espn = createEspn<Game, StandingBase>({ sport: 'basketball/nba', userAgent: 't', abbrFor: () => undefined, standingsRow: () => null });
    expect(await espn.scoreboardMonth('2027-02')).toEqual([]);
    expect(String(fetch.mock.calls[0]?.[0])).toContain('dates=202702&limit=1000');
  });
});
