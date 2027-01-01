# ygg-sports

The sports app behind ygg-nba, ygg-nfl, ygg-mlb, ygg-nhl, ygg-ncaaf and ygg-mls: the server
(SQLite store, ESPN reader, sync, scheduler, API), the web app (data hooks, pages, components,
layout and CSS on ygg-ui), where-to-watch resolvers, YouTube highlights, prefs and themes. Each
league app is a league config, its data functions, any layouts of its own and a theme stylesheet.
TypeScript source, linked as a folder by each app. See `CLAUDE.md`.

`site/` is [ygg-sports.mikeobrien.io](https://ygg-sports.mikeobrien.io): all six in one app, with a front page of every
sport's games for any day. It needs the six apps and ygg-ui beside it (`npm run build`, then `npm run preview`).
