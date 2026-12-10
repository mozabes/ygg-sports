import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shortCache } from './cache';
import { createHighlightSync } from './highlights';
import { createQuota, QuotaError } from './quota';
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
