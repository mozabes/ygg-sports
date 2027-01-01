/**
 * A whole sports server from a league description: the database, ESPN sync, the scheduler that
 * runs inside the server process, the JSON API, the command line, and serving the built web app.
 * A league is scheduled by day (NBA, MLB, NHL, MLS) or by week (NFL, college football).
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { addDays, easternDay, isDay } from '../core/days';
import type { DayResponse, Game, GameDetail, HighlightMatch, PostseasonResponse, StandingBase, StatusResponse, WeekRef, WeekResponse } from '../core/types';
import type { Weeks } from '../core/weeks';
import { shortCache } from './cache';
import { createEspn, type Espn, type EspnOptions } from './espn';
import { createHighlightSync } from './highlights';
import { createStore, type Store } from './store';

export interface ServerLeague<G extends Game = Game, S extends StandingBase = StandingBase> {
  /** "ygg-nba": names the database file, the log lines and the ESPN user agent. */
  id: string;
  /** The port in development and production (`PORT` overrides). */
  port: number;
  schedule: 'day' | 'week';
  /** The ESPN client's options, less the user agent. */
  espn: Omit<EspnOptions<G, S>, 'userAgent'>;
  /** How many teams a complete standings snapshot has; partial ones aren't saved. */
  teamCount: number;
  /** The season a day belongs to (ESPN's year). */
  seasonFor(day: string): number;
  /** The league's weeks, for `schedule: 'week'`. */
  weeks?: Weeks;
  /** For `schedule: 'day'`: also fetch ESPN's current slate, so the offseason knows the next game day. */
  nextSlate?: boolean;
  /** Include each game's box stats with a team's games (a season log of team stats). */
  teamStats?: boolean;
  highlights: {
    /** The league's YouTube channel id (UC…). */
    channelId: string;
    /** The game a video title names, or null for anything that isn't game highlights. */
    match(title: string, published: string): HighlightMatch | null;
  };
  /** The league's own schema changes, run after the shared schema. */
  migrate?(db: DatabaseSync): void;
  /** The league's own endpoints, under /api. */
  routes?(api: Hono, ctx: LeagueContext<G, S>): void;
}

export interface LeagueContext<G extends Game, S extends StandingBase> {
  store: Store<G, S>;
  /** The season being played now. */
  season(): number;
  /** ESPN, for endpoints read live rather than stored (college football's rankings). */
  espn: Espn<G, S>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function createSportsServer<G extends Game, S extends StandingBase>(league: ServerLeague<G, S>, entryUrl: string) {
  // The repo root (three up from apps/server/src or apps/server/dist), so relative paths in .env
  // mean the same thing from any workspace.
  const root = resolve(fileURLToPath(new URL('.', entryUrl)), '../../..');
  const env = {
    HOST: process.env.HOST ?? '127.0.0.1',
    PORT: Number(process.env.PORT ?? league.port),
    DB_PATH: resolve(root, process.env.DB_PATH ?? `data/${league.id}.sqlite`),
    SYNC: process.env.SYNC !== '0',
    WEB_DIST: process.env.WEB_DIST ? resolve(root, process.env.WEB_DIST) : null,
    /** Optional. Lets highlights reach back through the season; without it only new uploads are seen. */
    YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY || null,
  };

  const store = createStore<G, S>(env.DB_PATH, { migrate: league.migrate });
  const espn = createEspn<G, S>({ ...league.espn, userAgent: `${league.id}/0.1 (personal schedule site)` });
  const season = () => league.seasonFor(easternDay());
  const weeks = league.weeks;
  if (league.schedule === 'week' && !weeks) throw new Error(`${league.id}: a league scheduled by week needs its weeks`);

  /* ---------------------------------------------------------------- sync */

  /** When ESPN last answered with games (ISO). Null until the first sync after a start. */
  let fetchedAt: string | null = null;
  function saveFetched(games: G[]): void {
    store.saveGames(games);
    fetchedAt = new Date().toISOString();
  }

  /** Pulls `count` days starting at `from`, one request per day, a little apart. */
  async function syncDays(from: string, count: number, gapMs = 250): Promise<G[]> {
    const all: G[] = [];
    for (let i = 0; i < count; i++) {
      const games = await espn.scoreboard(addDays(from, i));
      saveFetched(games);
      all.push(...games);
      if (i < count - 1) await sleep(gapMs);
    }
    return all;
  }

  /** The season being played, per ESPN (falls back to the calendar), and its current week. */
  async function liveWeek(): Promise<{ season: number; week: WeekRef | null }> {
    try {
      const { current } = await espn.scoreboardWeek(0);
      const s = current.season || season();
      // In the preseason, the season's first regular week.
      return { season: s, week: current.seasonType === 1 ? (weeks!.ALL_WEEKS[0] ?? null) : { seasonType: current.seasonType, week: current.week } };
    } catch {
      return { season: season(), week: null };
    }
  }

  /** Pulls each week given, one request each, a little apart. */
  async function syncWeeks(s: number, list: readonly WeekRef[], gapMs = 250): Promise<G[]> {
    const all: G[] = [];
    for (const [i, w] of list.entries()) {
      const { games, byes } = await espn.scoreboardWeek(s, w);
      saveFetched(games);
      if (w.seasonType === 2) store.saveByes(s, w, byes);
      all.push(...games);
      if (i < list.length - 1) await sleep(gapMs);
    }
    return all;
  }

  /** The current week and the ones either side: late finals, flexed games, new broadcast listings. */
  async function syncAroundCurrent(): Promise<G[]> {
    const all = weeks!.ALL_WEEKS;
    const { season: s, week } = await liveWeek();
    const at = week ?? store.currentWeek(s) ?? all[0]!;
    const i = Math.max(0, all.findIndex((w) => weeks!.sameWeek(w, at)));
    return syncWeeks(s, all.slice(Math.max(0, i - 1), i + 2));
  }

  /** Fetches the box for each finished game that lacks one. Gives up on a game after 3 days. */
  async function syncBoxes(): Promise<number> {
    let n = 0;
    const today = easternDay();
    for (const id of store.gamesNeedingBox()) {
      const box = await espn.teamBox(id).catch(() => []);
      if (box.length === 2) {
        store.saveBox(id, box);
        n++;
      } else {
        const g = store.gameById(id);
        if (!g || g.day < addDays(today, -3)) store.saveBox(id, []);
      }
      await sleep(250);
    }
    return n;
  }

  /**
   * Closing lines for finished games, a few at a time so live scores aren't held up. Past games fill
   * in newest first. An error leaves the rest for the next tick.
   */
  async function syncClosingOdds(): Promise<void> {
    for (const g of store.gamesNeedingOdds(10)) {
      store.saveClosingOdds(g.id, await espn.closingOdds(g));
      await sleep(200);
    }
  }

  /** Cities for games finished before they were kept, one day or week a tick, newest first. */
  async function syncPlaces(): Promise<void> {
    const g = store.gameNeedingPlace();
    if (!g) return;
    const list = weeks && g.week ? (await espn.scoreboardWeek(g.season, { seasonType: g.seasonType, week: g.week })).games : await espn.scoreboard(g.day);
    store.savePlaces(list, g);
  }

  async function syncStandings(): Promise<void> {
    const rows = await espn.standings();
    if (rows.length >= league.teamCount) store.saveStandings(easternDay(), rows);
  }

  /** Refetches older days or weeks left with unfinished games, which the regular sync no longer reaches. */
  async function syncUnfinished(): Promise<void> {
    const before = addDays(easternDay(), -1);
    if (weeks) for (const { season: s, ...w } of store.unfinishedWeeks(before)) await syncWeeks(s, [w]);
    else for (const d of store.unfinishedDays(before)) await syncDays(d, 1);
  }

  /** The regular full sync: the schedule around now, older games never finished, new boxes, standings. */
  async function syncFull(): Promise<G[]> {
    let games: G[];
    if (weeks) games = await syncAroundCurrent();
    else {
      // Yesterday through a week out: catches late finals, postponements and new broadcast listings.
      games = await syncDays(addDays(easternDay(), -1), 9);
      if (league.nextSlate) store.saveGames(await espn.nextSlate());
    }
    await syncUnfinished();
    await syncBoxes();
    await syncStandings();
    return games;
  }

  /**
   * The rest of the season's schedule, as far as the source has it. By week: every week left. By day: a month a
   * request, until two months in a row are empty after the first games (the offseason), a year at most.
   */
  async function syncSeason(): Promise<number> {
    if (weeks) {
      const { season: s, week } = await liveWeek();
      const from = weeks.ALL_WEEKS.findIndex((w) => week && weeks.sameWeek(w, week));
      return (await syncWeeks(s, weeks.ALL_WEEKS.slice(Math.max(0, from)), 500)).length;
    }
    const today = easternDay();
    let total = 0;
    let empty = 0;
    for (let i = 0; i < 12; i++) {
      const at = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + i, 1));
      const month = at.toISOString().slice(0, 7);
      const games = await espn.scoreboardMonth(month);
      empty = games.length > 0 ? 0 : empty + 1;
      if (games.length > 0) {
        saveFetched(games);
        store.dropUnlisted(month, today, games);
        total += games.length;
      }
      if (total > 0 && empty === 2) break;
      await sleep(500);
    }
    return total;
  }

  /* ---------------------------------------------------------------- highlights */

  /** Matches every stored upload to games. Local only, no API calls, so it is safe to run often. */
  function matchStored(): number {
    let n = 0;
    for (const u of store.uploads.all()) {
      const m = league.highlights.match(u.title, u.published);
      if (!m) continue;
      // With no date or week in the title, the game ended the day it was posted (Eastern) or the
      // day before (late games are posted after midnight); failing those, the pair's latest game.
      const tries: HighlightMatch[] = m.day || m.week ? [m] : [{ ...m, day: easternDay(u.published) }, { ...m, day: addDays(easternDay(u.published), -1) }, m];
      if (tries.some((t) => store.saveHighlight(t, u))) n++;
    }
    return n;
  }

  const highlights = createHighlightSync({
    channelId: league.highlights.channelId,
    apiKey: env.YOUTUBE_API_KEY,
    quota: store.quota,
    uploads: store.uploads,
    matchStored,
    oldestMissingDay: store.oldestMissingHighlightDay,
  });

  /* ---------------------------------------------------------------- scheduler */

  const TICK_MS = 30_000;
  const FULL_EVERY_MS = 3 * 60 * 60 * 1000;
  // ESPN posts broadcasters late (often the day before or the day of), so today and tomorrow refresh hourly.
  const NEAR_EVERY_MS = 60 * 60 * 1000;
  // With games still to start today, odds move: refresh sooner.
  const ODDS_EVERY_MS = 10 * 60 * 1000;
  const FEED_EVERY_MS = 10 * 60 * 1000;
  const BACKFILL_EVERY_MS = 6 * 60 * 60 * 1000;
  // The whole season's schedule: start times and broadcasters far off change now and then.
  const SEASON_EVERY_MS = 24 * 60 * 60 * 1000;
  const last = { full: 0, near: 0, season: 0, feed: 0, backfill: 0 };
  let running = false;

  /** A game counts as live from two minutes before it starts until the source calls it final. */
  const isLive = (g: G, soon: string) => g.state !== 'post' && g.start <= soon;

  /** Today and tomorrow, or the current week. */
  async function syncNear(now: Date): Promise<void> {
    if (!weeks) return void (await syncDays(easternDay(now), 2));
    const s = league.seasonFor(easternDay(now));
    const week = store.currentWeek(s);
    if (week) await syncWeeks(s, [week]);
  }

  async function syncLive(now: Date): Promise<void> {
    const soon = new Date(now.getTime() + 2 * 60_000).toISOString();
    let before: G[];
    let refresh: () => Promise<G[]>;
    if (weeks) {
      const s = league.seasonFor(easternDay(now));
      const week = store.currentWeek(s);
      if (!week) return;
      before = store.gamesInWeek(s, week);
      refresh = () => syncWeeks(s, [week]);
    } else {
      const today = easternDay(now);
      const days = [addDays(today, -1), today].filter((d) => store.gamesOnDay(d).some((g) => isLive(g, soon)));
      if (days.length === 0) return;
      before = days.flatMap(store.gamesOnDay);
      refresh = () => syncDays(days[0]!, days.length);
    }
    if (!before.some((g) => isLive(g, soon))) return;
    const finals = before.filter((g) => g.state === 'post').length;
    const after = (await refresh()).filter((g) => g.state === 'post').length;
    if (after > finals) {
      await syncBoxes();
      await syncStandings();
      console.log(`[sync] ${after - finals} game(s) went final`);
    }
  }

  async function tick(): Promise<void> {
    if (running) return;
    running = true;
    try {
      const now = new Date();
      const t = now.getTime();
      if (t - last.full > FULL_EVERY_MS) {
        await syncFull();
        last.full = last.near = t;
        console.log('[sync] full sync done');
        return;
      }
      if (t - last.season > SEASON_EVERY_MS) {
        last.season = t - SEASON_EVERY_MS + NEAR_EVERY_MS; // after an error, again in an hour
        const n = await syncSeason();
        last.season = t;
        console.log(`[sync] season schedule: ${n} games`);
        return;
      }
      // Highlights: a channel's feed holds only its newest 15 uploads, so poll it often; the API
      // backfill (only with YOUTUBE_API_KEY) catches anything the feed missed.
      if (t - last.feed > FEED_EVERY_MS) {
        last.feed = t;
        const n = await highlights.syncRecent().catch((e: unknown) => (console.error('[highlights]', errText(e)), 0));
        if (n) console.log(`[highlights] ${n} games matched`);
      }
      if (t - last.backfill > BACKFILL_EVERY_MS) {
        last.backfill = t;
        const n = await highlights.backfill().catch((e: unknown) => (console.error('[highlights]', errText(e)), 0));
        if (n) console.log(`[highlights] ${n} games matched after backfill`);
      }
      const startsToday = store.gamesOnDay(easternDay(now)).some((g) => g.state === 'pre');
      if (t - last.near > (startsToday ? ODDS_EVERY_MS : NEAR_EVERY_MS)) {
        await syncNear(now);
        last.near = t;
      }
      await syncLive(now);
      await syncClosingOdds();
      await syncPlaces();
    } catch (e) {
      console.error('[sync]', errText(e));
    } finally {
      running = false;
    }
  }

  /* ---------------------------------------------------------------- API */

  // Box scores for games in progress, fetched only when someone opens the game page and cached
  // for 30 s, so many viewers cost one request. Never stored: the final box is saved when it ends.
  const liveBox = shortCache((id) => espn.teamBox(id), []);

  const api = new Hono()
    .get('/health', (c) => c.json({ ok: true }))
    .get('/status', (c) => {
      const body: StatusResponse = { updatedAt: fetchedAt ?? store.lastSavedAt() };
      return c.json(body);
    })
    .get('/games/:id', async (c) => {
      const g = store.gameById(c.req.param('id'));
      if (!g) return c.json({ error: 'not found' }, 404);
      // A game in progress gets its box live; a finished one from the database.
      const box = g.state === 'in' ? await liveBox(g.id) : store.boxFor(g.id);
      const detail: GameDetail<G> = { ...g, box, highlights: store.highlightsFor(g.id) };
      return c.json(detail);
    })
    .get('/standings', (c) => {
      const day = c.req.query('day');
      if (day && !isDay(day)) return c.json({ error: 'day must be YYYY-MM-DD' }, 400);
      return c.json(store.standingsAt(day));
    })
    .get('/teams/:abbr/games', (c) => {
      const abbr = c.req.param('abbr').toUpperCase();
      const s = Number(c.req.query('season') ?? season());
      const games = store.gamesForTeam(abbr, s);
      // Between seasons: the finished one, then the next one's schedule once it's out.
      if (!c.req.query('season') && games.every((g) => g.state === 'post')) games.push(...store.gamesForTeam(abbr, s + 1));
      return c.json({ team: abbr, season: s, games, ...(league.teamStats ? { stats: store.teamStatsBySeason(abbr, s) } : {}) });
    });

  if (weeks) {
    api.get('/weeks/:slug', (c) => {
      const s = season();
      const current = store.currentWeek(s) ?? weeks.ALL_WEEKS[0]!;
      const slug = c.req.param('slug');
      const w = slug === 'current' ? current : weeks.parseWeekSlug(slug);
      if (!w) return c.json({ error: `no week "${slug}"` }, 400);
      const body: WeekResponse<G> = {
        season: s,
        seasonType: w.seasonType,
        week: w.week,
        games: store.gamesInWeek(s, w),
        byes: store.byesInWeek(s, w),
        current: { seasonType: current.seasonType, week: current.week },
      };
      return c.json(body);
    });
  }
  // By day, in leagues scheduled by week too: ygg-sports' front page shows one day of every sport.
  api.get('/games', (c) => {
    const day = c.req.query('day') ?? easternDay();
    if (!isDay(day)) return c.json({ error: 'day must be YYYY-MM-DD' }, 400);
    const games = store.gamesOnDay(day);
    // An empty day says where the next slate is (or, in the offseason, where the last one was).
    const nextDay = games.length === 0 ? store.nextGameDay(day) : null;
    const body: DayResponse<G> = { day, games, nextDay, ...(games.length === 0 && !nextDay ? { lastDay: store.lastGameDay(day) } : {}) };
    return c.json(body);
  });
  // A season's postseason games and the standings that seeded it: this season's latest snapshot,
  // or a past season's final standings from ESPN (cached).
  const pastStandings = shortCache((s) => espn.standings(Number(s)), [] as S[], 10 * 60_000);
  api.get('/postseason', async (c) => {
    const now = season();
    const s = Number(c.req.query('season') ?? now);
    if (!Number.isInteger(s)) return c.json({ error: 'season must be a year' }, 400);
    const standings = s === now ? store.standingsAt().rows : await pastStandings(String(s));
    const body: PostseasonResponse<G, S> = { season: s, current: now, seasons: store.postseasonSeasons(), games: store.gamesOfType(s, 3), standings };
    return c.json(body);
  });
  league.routes?.(api, { store, season, espn });

  const app = new Hono().route('/api', api);

  /* ---------------------------------------------------------------- serve, CLI */

  /** Serves the API (and in production the built web app, from WEB_DIST) and starts the scheduler. */
  function start(): void {
    const top = new Hono();
    const dist = env.WEB_DIST;
    if (dist && existsSync(`${dist}/index.html`)) {
      const indexHtml = readFileSync(`${dist}/index.html`, 'utf8');
      // The shell names hashed asset files, so it must never be cached.
      const shell = (c: Context) => {
        c.header('Cache-Control', 'no-cache');
        return c.html(indexHtml);
      };
      top
        .use('/assets/*', serveStatic({ root: dist, onFound: (_p, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable') }))
        .get('/assets/*', (c) => c.notFound())
        .route('/', app)
        .get('/', shell)
        .get('/index.html', shell)
        .use('*', serveStatic({ root: dist }))
        .get('*', (c) => (c.req.path.startsWith('/api/') ? c.notFound() : shell(c)));
      console.log(`serving web app from ${dist}`);
    } else {
      top.route('/', app);
    }
    if (env.SYNC) {
      void tick();
      setInterval(() => void tick(), TICK_MS);
    } else console.log('SYNC=0: serving the database as is');
    serve({ fetch: top.fetch, hostname: env.HOST, port: env.PORT }, (info) => {
      console.log(`${league.id} server on http://${info.address}:${info.port}`);
    });
  }

  /** Coverage, what is still missing, and highlight-looking titles the matcher doesn't understand. */
  function report() {
    const missing = store.gamesMissingHighlights();
    const total = store.countFinishedGames();
    const uploads = store.uploads.all();
    console.log(`${total - missing.length} of ${total} finished games have full highlights; ${uploads.length} uploads stored`);
    if (missing.length) console.log(`missing:\n${missing.map((g) => `  ${g.day} ${g.away} at ${g.home}`).join('\n')}`);
    const odd = uploads.filter((u) => /highlights/i.test(u.title) && !league.highlights.match(u.title, u.published)).map((u) => `  ${u.published.slice(0, 10)}  ${u.title}`);
    if (odd.length) console.log(`highlight titles not matched (${odd.length}):\n${odd.join('\n')}`);
    const q = store.quota.usageToday();
    console.log(`YouTube quota today (${q.day} Pacific): ${q.units} of ${q.budget} units${q.blocked ? ', paused' : ''}`);
  }

  const USAGE = weeks
    ? 'usage: cli.ts sync | backfill [season] | highlights | highlights:report'
    : 'usage: cli.ts sync | backfill <from YYYY-MM-DD> [to YYYY-MM-DD] | highlights | highlights:report';

  /**
   * npm run sync          the schedule around now and for the rest of the season, boxes, standings, highlights
   * npm run backfill      by day: every day from <from> to yesterday (or <to>); by week: a whole season. Then boxes.
   */
  async function cli([cmd, a, b]: string[]): Promise<void> {
    if (cmd === 'sync') {
      const games = await syncFull();
      const ahead = await syncSeason();
      const hl = (await highlights.syncRecent()) + (await highlights.backfill());
      console.log(`${games.length} games around now, ${ahead} for the rest of the season, boxes and standings saved, ${hl} highlights`);
    } else if (cmd === 'backfill' && weeks) {
      const s = a ? Number(a) : (await liveWeek()).season;
      console.log(`backfilling the ${s} season, week by week`);
      const games = await syncWeeks(s, weeks.ALL_WEEKS, 400);
      console.log(`${games.length} games saved; fetching boxes (this takes a while)`);
      console.log(`${await syncBoxes()} boxes saved`);
      await syncStandings();
    } else if (cmd === 'backfill' && a && isDay(a)) {
      const to = b && isDay(b) ? b : addDays(easternDay(), -1);
      const n = Math.round((Date.parse(to) - Date.parse(a)) / 86_400_000) + 1;
      console.log(`backfilling ${n} days, ${a} to ${to}`);
      const games = await syncDays(a, n, 400);
      console.log(`${games.length} games saved; fetching boxes (this takes a while)`);
      console.log(`${await syncBoxes()} boxes saved`);
    } else if (cmd === 'highlights') {
      await highlights.syncRecent();
      await highlights.backfill();
      report();
    } else if (cmd === 'highlights:report') {
      matchStored();
      report();
    } else {
      console.error(USAGE);
      process.exit(1);
    }
  }

  return { app, store, espn, env, start, cli, syncFull, syncSeason };
}

export type AppType = ReturnType<typeof createSportsServer>['app'];
