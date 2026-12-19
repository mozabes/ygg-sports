import { useSyncExternalStore } from 'react';
import type { WatchPrefs } from '../core/watch';

/** Followed teams, TV market, services and whether to show odds. Kept in this browser only: no accounts. */
export interface Prefs<S extends string = string> extends WatchPrefs<S> {
  teams: string[];
  /** Show betting odds, pregame and closing. */
  odds: boolean;
}

/**
 * A localStorage-backed prefs store under `key`, shared by every component through one cache and
 * kept in step across tabs. No services by default: until you say what you have, games show their
 * real broadcast listings.
 */
export function createPrefs<S extends string>(key: string) {
  const DEFAULTS: Prefs<S> = { teams: [], market: null, services: [], odds: true };
  let cache: Prefs<S> | null = null;
  const listeners = new Set<() => void>();

  function read(): Prefs<S> {
    if (cache) return cache;
    try {
      cache = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Prefs<S>>) };
    } catch {
      cache = DEFAULTS;
    }
    return cache;
  }

  function setPrefs(update: Partial<Prefs<S>>) {
    cache = { ...read(), ...update };
    localStorage.setItem(key, JSON.stringify(cache));
    listeners.forEach((l) => l());
  }

  const toggle = <T>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const subscribe = (l: () => void) => {
    listeners.add(l);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        cache = null;
        l();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(l);
      window.removeEventListener('storage', onStorage);
    };
  };

  return {
    setPrefs,
    toggleTeam: (abbr: string) => setPrefs({ teams: toggle(read().teams, abbr) }),
    toggleService: (id: S) => setPrefs({ services: toggle(read().services, id) }),
    usePrefs: (): Prefs<S> => useSyncExternalStore(subscribe, read),
  };
}
