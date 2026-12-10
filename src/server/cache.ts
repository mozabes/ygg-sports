/**
 * Caches a promise per key for `ttlMs`, so many viewers of a live game cost one request. Entries
 * older than ten minutes are dropped. Failures resolve to `fallback`.
 */
export function shortCache<T>(load: (key: string) => Promise<T>, fallback: T, ttlMs = 30_000): (key: string) => Promise<T> {
  const cache = new Map<string, { at: number; value: Promise<T> }>();
  return (key) => {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value;
    const value = load(key).catch(() => fallback);
    cache.set(key, { at: Date.now(), value });
    for (const [k, v] of cache) if (Date.now() - v.at > 10 * 60_000) cache.delete(k);
    return value;
  };
}
