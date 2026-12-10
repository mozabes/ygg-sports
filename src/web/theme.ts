import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'dark' | 'light' | 'system';

export const THEME_CHOICES: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Match device' },
];

export interface ThemeOptions {
  /** localStorage key, e.g. "ygg-nhl:theme". Also the name of the event fired on every change. */
  key: string;
  /** What a first visit gets. */
  fallback: 'dark' | 'light';
  /** The browser bar colour (meta theme-color) for each mode: the page background. */
  barColor: { dark: string; light: string };
}

/** The viewer's theme choice, stored in this browser, applied as ygg-ui's theme class on <html>. */
export function createTheme({ key, fallback, barColor }: ThemeOptions) {
  const storedTheme = (): ThemeChoice => {
    const v = localStorage.getItem(key);
    return v === 'dark' || v === 'light' || v === 'system' ? v : fallback;
  };
  const prefersDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = (choice: ThemeChoice = storedTheme()) => choice === 'dark' || (choice === 'system' && prefersDark());

  function applyTheme(choice: ThemeChoice) {
    localStorage.setItem(key, choice);
    const dark = isDark(choice);
    const root = document.documentElement;
    root.classList.remove('ygg-theme-light', 'ygg-theme-dark');
    root.classList.add(dark ? 'ygg-theme-dark' : 'ygg-theme-light');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? barColor.dark : barColor.light);
    window.dispatchEvent(new Event(key));
  }

  function initTheme() {
    applyTheme(storedTheme());
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (storedTheme() === 'system') applyTheme('system');
    });
  }

  const subscribe = (l: () => void) => {
    window.addEventListener(key, l);
    return () => window.removeEventListener(key, l);
  };

  return {
    storedTheme,
    isDark,
    applyTheme,
    initTheme,
    /** The stored choice, re-rendering on change. */
    useTheme: (): ThemeChoice => useSyncExternalStore(subscribe, storedTheme),
    /** Whether dark is showing, re-rendering on change. */
    useIsDark: (): boolean => useSyncExternalStore(subscribe, () => isDark()),
  };
}
