# ygg-sports — Claude Code context

The code ygg-nba, ygg-nfl, ygg-mlb and ygg-nhl share because it doesn't depend on the sport.
TypeScript source, no build: each app links it as a folder (`file:../../../ygg-sports` from its
`packages/shared`, `apps/server` and `apps/web`) and compiles it with its own code. Private, like the apps.

```bash
npm install            # dev deps only (types, vitest); the apps bring their own React
npm run typecheck && npm test
```

## What's here

- **`@mozabes/ygg-sports`** (`src/core`, no dependencies): Eastern-date helpers (`easternDay`,
  `addDays`, `isDay`); the watch types (`Broadcast`, `WatchPrefs`, `WatchOption`, `WatchResult`)
  and `resolvePassWatch`, the resolver for leagues whose out-of-market package carries every
  game that is neither local nor a national exclusive (NBA, MLB, NHL). The NFL keeps its own
  regional-Sunday resolver on the same types.
- **`/server`** (`src/server`, node built-ins only, takes the app's `DatabaseSync`): `createQuota`
  (YouTube budget, `api_usage` table), `createUploadStore` (`yt_uploads` table), `feed` /
  `uploadsPage` (YouTube), `createHighlightSync` (recent + backfill, given the app's matcher),
  `shortCache` (the live box cache).
- **`/web`** (`src/web`, peer React): `createPrefs(key)` (followed teams, market, services in
  localStorage), `createTheme({ key, fallback, barColor })` with `useTheme` / `useIsDark`,
  `THEME_CHOICES`, `listing(game)` (the raw broadcast listing).

## What stays in each app

Everything about the league: teams and markets, broadcaster rules and services, ESPN parsing,
standings, the highlight title matcher, seasons (`seasonFor`), the sync schedule, and all UI.
Presentation is not shared: the apps render with ygg-ui in their own looks.

## Rules

- Nothing sport-specific goes in. If two apps need it with different rules, take the rules as
  options (see `PassRules`, `HighlightSyncOptions`).
- Core and server import no packages. Web imports only React; never ygg-ui (the apps own the UI).
- Change something here, then run typecheck and tests in all four apps.
- Apps' Vite configs dedupe React; their web tsconfigs pin `react` types to the app's copy, which
  also covers these files.
