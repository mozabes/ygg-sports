import { addDays } from '../core/days';
import { QuotaError, type Quota } from './quota';
import type { UploadStore } from './uploads';
import * as yt from './youtube';

export interface HighlightSyncOptions {
  channelId: string;
  /** YOUTUBE_API_KEY, or null for the public feed only. */
  apiKey: string | null;
  quota: Quota;
  uploads: UploadStore;
  /** Matches every stored upload to games (the league's title rules); returns how many matched. */
  matchStored(): number;
  /** The oldest finished game's day still missing highlights, or null. */
  oldestMissingDay(): string | null;
}

export function createHighlightSync(o: HighlightSyncOptions) {
  /**
   * Newest uploads. With an API key, reads the uploads playlist (1 unit a page) and keeps paging
   * while every video on the page is new, so nothing slips past between checks. Without a key, or
   * when the quota is paused, falls back to the public feed (newest 15).
   */
  async function syncRecent(): Promise<number> {
    if (o.apiKey) {
      try {
        let token: string | undefined;
        for (let page = 0; page < 10; page++) {
          const { items, next } = await yt.uploadsPage({ channelId: o.channelId, key: o.apiKey, quota: o.quota }, token);
          const fresh = o.uploads.save(items);
          if (fresh < items.length || !next) break;
          token = next;
        }
        return o.matchStored();
      } catch (e) {
        if (!(e instanceof QuotaError)) throw e;
        console.warn(`[highlights] ${e.message}; using the public feed`);
      }
    }
    o.uploads.save(await yt.feed(o.channelId));
    return o.matchStored();
  }

  /**
   * With an API key: walks the uploads playlist back until it is older than the oldest finished
   * game missing highlights (and older than anything already stored). At most 400 pages.
   */
  async function backfill(): Promise<number> {
    const key = o.apiKey;
    const missing = o.oldestMissingDay();
    if (!key || !missing) return o.matchStored();
    const stop = `${addDays(missing, -1)}T00:00:00Z`;
    const have = o.uploads.oldest();
    if (have && have <= stop) return o.matchStored();
    let token: string | undefined;
    for (let page = 0; page < 400; page++) {
      const { items, next } = await yt.uploadsPage({ channelId: o.channelId, key, quota: o.quota }, token);
      o.uploads.save(items);
      const last = items[items.length - 1];
      if (!next || !last || last.published < stop) break;
      token = next;
    }
    return o.matchStored();
  }

  return { syncRecent, backfill };
}
