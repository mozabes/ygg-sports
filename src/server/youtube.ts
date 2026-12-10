/**
 * A league's highlight videos from YouTube. Two sources:
 * - the channel's public RSS feed (no key): only the 15 newest uploads, so it is polled often;
 * - with an API key, the channel's uploads playlist via the Data API (1 quota unit per 50
 *   videos), which reaches back through the whole season.
 */
import type { Quota } from './quota';

export interface Upload {
  videoId: string;
  title: string;
  published: string;
}

/** A channel's uploads playlist is its id with UC swapped for UU. */
export const uploadsPlaylist = (channelId: string) => `UU${channelId.slice(2)}`;

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export async function feed(channelId: string): Promise<Upload[]> {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, {
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`YouTube feed ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
    .map(([, e]) => ({
      videoId: /<yt:videoId>([^<]+)<\/yt:videoId>/.exec(e!)?.[1] ?? '',
      title: decode(/<title>([^<]*)<\/title>/.exec(e!)?.[1] ?? ''),
      published: /<published>([^<]+)<\/published>/.exec(e!)?.[1] ?? '',
    }))
    .filter((u) => u.videoId);
}

/** One page (50) of a channel's uploads playlist, newest first. */
export async function uploadsPage(
  opts: { channelId: string; key: string; quota: Quota },
  pageToken?: string,
): Promise<{ items: Upload[]; next: string | null }> {
  const q = new URLSearchParams({ part: 'snippet', maxResults: '50', playlistId: uploadsPlaylist(opts.channelId), key: opts.key });
  if (pageToken) q.set('pageToken', pageToken);
  opts.quota.spend(1); // playlistItems.list costs 1 unit per call
  const res = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${q}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 403 && /quotaExceeded|dailyLimitExceeded|rateLimitExceeded/.test(body)) opts.quota.block();
    // Never echo the request URL: it carries the key.
    throw new Error(`YouTube API ${res.status}: ${/"message":\s*"([^"]+)"/.exec(body)?.[1] ?? 'request failed'}`);
  }
  const data = (await res.json()) as {
    nextPageToken?: string;
    items?: { snippet?: { title?: string; publishedAt?: string; resourceId?: { videoId?: string } } }[];
  };
  return {
    items: (data.items ?? [])
      .map((i) => ({ videoId: i.snippet?.resourceId?.videoId ?? '', title: i.snippet?.title ?? '', published: i.snippet?.publishedAt ?? '' }))
      .filter((u) => u.videoId),
    next: data.nextPageToken ?? null,
  };
}
