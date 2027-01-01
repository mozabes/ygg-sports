# ygg-sports — Claude Code context

The sports app that ygg-nba, ygg-nfl, ygg-mlb, ygg-nhl, ygg-ncaaf and ygg-mls are built on. A
league app gives a league config, its data functions, any layouts of its own and a theme.css;
everything else is here. TypeScript source, no build: each app links it as a folder
(`file:../../../ygg-sports` from its `packages/shared`, `apps/server` and `apps/web`) and compiles it
with its own code. Public (MIT), like the apps.

```bash
npm install            # dev deps only (types, vitest, ygg-ui, router, query); the apps bring their own
npm run typecheck && npm test
npm run build          # ygg-sports: the front page and all six apps into site/dist
npm run dev            # its front page on :5208, with live data (LOCAL=1: from the servers running here)
npm run preview        # the whole build on :5208
```

## What's here

- **`@mozabes/ygg-sports`** (`src/core`, no dependencies): the shapes every league shares
  (`Game`, `GameDetail`, `TeamBox` with player groups, `StandingBase`, day/week/team responses,
  `HighlightMatch`); Eastern-date helpers; `createWeeks` / `regularWeeks` for leagues scheduled by
  week; the watch types and two resolvers: `resolvePassWatch` (an out-of-market package with
  blackouts: NBA, MLB, NHL) and `resolveListedWatch` (no blackouts, every listing open, optionally
  one service with every game: college football, MLS). The NFL keeps its own regional-Sunday resolver.
  `buildBracket(spec, games, standings)` (`bracket.ts`): a league's `BracketSpec` (sides, rounds
  with series lengths, an optional final, where a game goes, its entrants by bracket position,
  `seedFromGame`, `reseed`) turns a season's postseason games into a bracket: series tallied
  (shootout `winner`s counted), each matchup placed between the two that fed it (from results
  first, then seed position), byes, "Winner of …" slots, and before the postseason the bracket
  as it would be if the season ended today.
- **`/server`** (`src/server`, node built-ins plus hono): `createSportsServer(league, import.meta.url)`
  takes a `ServerLeague` (id, port, `schedule: 'day' | 'week'`, ESPN options and hooks, team count,
  `seasonFor`, weeks, highlights channel and title matcher, optional migration and routes) and
  returns `{ app, store, espn, env, start, cli, syncFull }`. Inside: `createStore` (games with the
  league's own fields as JSON `extra`, boxes, standings rows as JSON, byes, highlights, uploads,
  quota; migrates the apps' older databases), `createEspn` (scoreboard by day or week, boxes,
  standings walked with their group path; hooks `gameExtra`, `seasonType`, `note`, `groupNames`,
  `standingsRow`, `outsiders`), the sync and scheduler (full every 3 h, live while games are on,
  highlights; today's games every 10 min while some are still to start, for odds; finished games' closing lines from ESPN's core API, 10 a tick, and their stadiums' cities, a day or week a tick), the API (`/status` (when ESPN last answered), `/games?day` or `/weeks/:slug`, `/games/:id`, `/standings`,
  `/teams/:abbr/games`, `/postseason?season=` (games and the standings that seeded them: a past
  season's from ESPN), plus the league's routes) and the CLI (sync, backfill, highlights).
- **`/web`** (`src/web`, peer React): `createPrefs(key)`, `createTheme(...)`, `THEME_CHOICES`, `listing`.
- **`/ui`** (`src/ui`, peer React, ygg-ui, react-router, TanStack Query): `SportsApp` (query client,
  `LeagueProvider`, shell, routes; a league can replace any page and add its own), the `UiLeague`
  config (words, watch, box columns, standings sections and columns, About copy), data hooks
  (`useGames({ day } | { week })`, `useGame`, `useStandings`, `useTeamGames`, `useLeagueData`),
  pregame and closing odds (`OddsInline`, `OddsTable`, `useOdds`; off with the `odds` pref), components (`Logo`, `GameCard`, `GameGrid`, `WatchBlock`, `TeamList`, `MineDot`, `GameTag`),
  pages (Day, Week, Game, Team, Standings, Settings, About, and Playoffs at the league's
  `bracket.path` when it gives a `bracket`), `Bracket` / `MatchupCard` (own CSS, `bracket.css`), formatters, and the layout pieces
  (`SportsShell`, `Masthead`, `DayNav`).
- **The menu of sports** (`src/core/sports.ts`, `src/ui/SportMenu.tsx`): `SPORTS` is the one list of
  leagues and their addresses (ygg-sports also needs it in `site/` and its nginx template). `Masthead` puts the sport's icon at the right of every app's bar, which opens the list (a hamburger and a row of sports were tried and disliked), so a new
  league added there reaches all of them on their next deploy. On a dev server its links go to the other dev servers.
- **`site/`: ygg-sports.mikeobrien.io, every sport in one app.** The front page (`Home.tsx`) is one day of every sport,
  your teams first, drawn with each league's own config (`leagues.ts` imports them from the apps). Each sport's app is
  the same code built with `--base /nba/` into a folder (`build.mjs`), so its look and pages stay its own and switching
  never leaves the site. nginx sends `/nba/api/` to the ygg-nba server; there is no server or database of its own.
  So anything with a path must use `BASE` (`/web`), never a bare `/logos/…` or `/api/…`, and anything kept in the
  browser needs a key with the league in it. `VITE_YGG_SPORTS` is set in these builds only.
- **Schedules:** `syncSeason` fetches the rest of the season once a day (a month a request, or every week left) and
  drops games the source no longer lists. `GET /games?day=` answers in every league.
- **`/ui/layout.css`** (every app) and **`/ui/content.css`** (every app but the NFL, which has its
  own layouts): the NFL's card layout for the rest, with default tokens. Each league keeps
  a style of its own in theme.css: fonts, corners, rule lines (`--ys-card-top`) and colours, not just colours. Values that differ by app are `--ys-*` custom properties set in
  the app's theme.css.

Each app's main.tsx imports its fonts, `@mozabes/ygg-ui/styles`, then `ui/layout.css` (and
`ui/content.css`), then its own theme.css and app.css.

## What stays in each app

What is the league's: teams and markets, broadcaster rules and services, the ESPN hooks (extra
game fields, standings row), the highlight title matcher, seasons and weeks, the `UiLeague`
config (its bracket spec too), pages only that league has (Cup, Rankings, the NFL's seed lists) and
its theme.css.

## Rules

- Nothing sport-specific goes in. If two leagues need it with different rules, take the rules as
  options or hooks (see `ServerLeague`, `UiLeague`, `PassRules`).
- Core imports no packages. Server imports only node built-ins and hono. `/web` imports only React.
  `/ui` imports ygg-ui, react-router and TanStack Query (peer dependencies; dev-installed here for
  the typecheck).
- Change something here, then run typecheck and tests in every sports app.
- Apps' Vite configs dedupe `react`, `react-dom`, `react-router`, `@mozabes/ygg-ui` and
  `@tanstack/react-query`, so `/ui` uses the app's copies (two copies split their React contexts).
  The apps' web tsconfigs pin `react` types to their copy; this repo's tsconfig pins its own the same way.
