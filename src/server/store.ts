import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { GAME_FIELDS, type Broadcast, type Game, type GameState, type Highlight, type HighlightMatch, type Odds, type StandingBase, type TeamBox, type WeekRef } from '../core/types';
import { createQuota } from './quota';
import { createUploadStore } from './uploads';

/**
 * A league's database: one SQLite file (node:sqlite, no native build) holding the current and past
 * seasons as synced from the source. It is rebuilt from the source if lost (`npm run backfill`).
 * A finished game is never rewritten once its box is in, except to add a note it never had.
 *
 * Games carry the shared fields as columns and the league's own fields as JSON (`extra`).
 * Standings rows and box scores are JSON too, since their columns are the sport's.
 */
type Row = Record<string, string | number | null>;

export interface StoreOptions {
  /** The league's own schema changes, run after the shared schema is in place. */
  migrate?(db: DatabaseSync): void;
}

const cols = (db: DatabaseSync, table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

function schema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      season INTEGER NOT NULL,
      season_type INTEGER NOT NULL,
      week INTEGER,
      start TEXT NOT NULL,
      day TEXT NOT NULL,
      home TEXT NOT NULL,
      away TEXT NOT NULL,
      home_score INTEGER,
      away_score INTEGER,
      state TEXT NOT NULL,
      detail TEXT NOT NULL,
      home_lines TEXT NOT NULL DEFAULT '[]',
      away_lines TEXT NOT NULL DEFAULT '[]',
      home_record TEXT,
      away_record TEXT,
      venue TEXT,
      place TEXT,
      broadcasts TEXT NOT NULL DEFAULT '[]',
      note TEXT,
      odds TEXT,
      odds_done INTEGER NOT NULL DEFAULT 0,
      extra TEXT NOT NULL DEFAULT '{}',
      box_done INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS games_day ON games (day);
    CREATE INDEX IF NOT EXISTS games_home ON games (season, home);
    CREATE INDEX IF NOT EXISTS games_away ON games (season, away);
    CREATE TABLE IF NOT EXISTS team_box (
      game_id TEXT NOT NULL REFERENCES games (id),
      team TEXT NOT NULL,
      stats TEXT NOT NULL,
      groups TEXT NOT NULL DEFAULT '[]',
      PRIMARY KEY (game_id, team)
    );
    CREATE TABLE IF NOT EXISTS highlights (
      game_id TEXT NOT NULL REFERENCES games (id),
      kind TEXT NOT NULL,
      video_id TEXT NOT NULL,
      title TEXT NOT NULL,
      published TEXT NOT NULL,
      PRIMARY KEY (game_id, kind)
    );
    CREATE TABLE IF NOT EXISTS byes (
      season INTEGER NOT NULL,
      season_type INTEGER NOT NULL,
      week INTEGER NOT NULL,
      team TEXT NOT NULL,
      PRIMARY KEY (season, season_type, week, team)
    );
  `);

  // Databases from before the apps shared this store: add the shared columns, move each app's
  // box-score shape into groups, and keep standings as one JSON row per team.
  const g = cols(db, 'games');
  if (!g.includes('week')) db.exec('ALTER TABLE games ADD COLUMN week INTEGER');
  if (!g.includes('note')) db.exec('ALTER TABLE games ADD COLUMN note TEXT');
  if (!g.includes('place')) db.exec('ALTER TABLE games ADD COLUMN place TEXT');
  if (!g.includes('odds')) db.exec('ALTER TABLE games ADD COLUMN odds TEXT');
  if (!g.includes('odds_done')) db.exec('ALTER TABLE games ADD COLUMN odds_done INTEGER NOT NULL DEFAULT 0');
  if (!g.includes('extra')) db.exec("ALTER TABLE games ADD COLUMN extra TEXT NOT NULL DEFAULT '{}'");
  db.exec('CREATE INDEX IF NOT EXISTS games_week ON games (season, season_type, week)');

  const b = cols(db, 'team_box');
  if (!b.includes('groups')) db.exec("ALTER TABLE team_box ADD COLUMN groups TEXT NOT NULL DEFAULT '[]'");
  if (b.includes('players')) {
    // One unnamed group from the old { labels, players, totals }.
    db.exec(`UPDATE team_box SET groups = json_array(json_object('name', '', 'labels', json_extract(players, '$.labels'),
               'players', json_extract(players, '$.players'), 'totals', json_extract(players, '$.totals')))
             WHERE players IS NOT NULL AND groups = '[]'`);
  }

  const s = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'standings'").get() ? cols(db, 'standings') : [];
  if (s.length > 0 && !s.includes('row')) {
    db.exec('ALTER TABLE standings RENAME TO standings_old');
    db.exec('CREATE TABLE standings (day TEXT NOT NULL, team TEXT NOT NULL, row TEXT NOT NULL, PRIMARY KEY (day, team))');
    // Rows already kept as JSON carry over; column-per-stat rows are dropped and refetched on the next sync.
    if (s.includes('data')) db.exec('INSERT INTO standings (day, team, row) SELECT day, team, data FROM standings_old');
    db.exec('DROP TABLE standings_old');
  }
  db.exec('CREATE TABLE IF NOT EXISTS standings (day TEXT NOT NULL, team TEXT NOT NULL, row TEXT NOT NULL, PRIMARY KEY (day, team))');
}

const FIELDS = new Set<string>(GAME_FIELDS);

export function createStore<G extends Game = Game, S extends StandingBase = StandingBase>(path: string, opts: StoreOptions = {}) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  schema(db);
  opts.migrate?.(db);

  const toGame = (r: Row): G => {
    const g: Game = {
      id: String(r.id),
      season: Number(r.season),
      seasonType: Number(r.season_type),
      ...(r.week === null || r.week === undefined ? {} : { week: Number(r.week) }),
      start: String(r.start),
      day: String(r.day),
      home: String(r.home),
      away: String(r.away),
      homeScore: r.home_score === null ? null : Number(r.home_score),
      awayScore: r.away_score === null ? null : Number(r.away_score),
      state: r.state as GameState,
      detail: String(r.detail),
      homeLines: JSON.parse(String(r.home_lines)) as number[],
      awayLines: JSON.parse(String(r.away_lines)) as number[],
      homeRecord: r.home_record === null ? null : String(r.home_record),
      awayRecord: r.away_record === null ? null : String(r.away_record),
      venue: r.venue === null ? null : String(r.venue),
      place: r.place ? String(r.place) : null,
      broadcasts: JSON.parse(String(r.broadcasts)) as Broadcast[],
      note: r.note === null || r.note === undefined ? null : String(r.note),
      highlight: r.highlight ? String(r.highlight) : null,
      ...(r.odds ? { odds: JSON.parse(String(r.odds)) as Odds } : {}),
    };
    return { ...g, ...(JSON.parse(String(r.extra ?? '{}')) as object) } as G;
  };

  /** Every game read goes through this, so each one carries its highlight id. */
  const GAME = `SELECT g.*, (SELECT video_id FROM highlights h WHERE h.game_id = g.id AND h.kind = 'full') AS highlight FROM games g`;
  const games = (sql: string, ...params: (string | number)[]): G[] => (db.prepare(`${GAME} ${sql}`).all(...params) as Row[]).map(toGame);
  /** Finished, played games: not preseason, postponed or canceled. */
  const PLAYED = `state = 'post' AND season_type <> 1 AND detail NOT LIKE 'Postponed%' AND detail NOT LIKE 'Canceled%'`;

  const upsert = db.prepare(`
    INSERT INTO games (id, season, season_type, week, start, day, home, away, home_score, away_score, state, detail,
                       home_lines, away_lines, home_record, away_record, venue, place, broadcasts, note, odds, extra, updated_at)
    VALUES (:id, :season, :seasonType, :week, :start, :day, :home, :away, :homeScore, :awayScore, :state, :detail,
            :homeLines, :awayLines, :homeRecord, :awayRecord, :venue, :place, :broadcasts, :note, :odds, :extra, :now)
    ON CONFLICT (id) DO UPDATE SET
      season = excluded.season, season_type = excluded.season_type, week = COALESCE(excluded.week, games.week),
      start = excluded.start, day = excluded.day, home = excluded.home, away = excluded.away,
      home_score = excluded.home_score, away_score = excluded.away_score, state = excluded.state, detail = excluded.detail,
      home_lines = excluded.home_lines, away_lines = excluded.away_lines,
      home_record = excluded.home_record, away_record = excluded.away_record, venue = excluded.venue, place = excluded.place,
      -- keep the last broadcast list we saw if the source drops it after the game
      broadcasts = CASE WHEN excluded.broadcasts = '[]' THEN games.broadcasts ELSE excluded.broadcasts END,
      note = COALESCE(excluded.note, games.note),
      -- the source drops odds once the game starts: keep the last ones
      odds = COALESCE(excluded.odds, games.odds),
      extra = excluded.extra,
      updated_at = excluded.updated_at
    -- a boxed game is final and frozen, except that a note it never had may be added
    WHERE games.box_done = 0 OR (games.note IS NULL AND excluded.note IS NOT NULL)
  `);

  function tx(f: () => void) {
    db.exec('BEGIN');
    try {
      f();
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  function saveGames(list: G[]): void {
    const now = new Date().toISOString();
    tx(() => {
      for (const g of list) {
        const extra = Object.fromEntries(Object.entries(g).filter(([k]) => !FIELDS.has(k)));
        upsert.run({
          id: g.id, season: g.season, seasonType: g.seasonType, week: g.week ?? null, start: g.start, day: g.day,
          home: g.home, away: g.away, homeScore: g.homeScore, awayScore: g.awayScore, state: g.state, detail: g.detail,
          homeLines: JSON.stringify(g.homeLines), awayLines: JSON.stringify(g.awayLines),
          homeRecord: g.homeRecord, awayRecord: g.awayRecord, venue: g.venue, place: g.place ?? null,
          broadcasts: JSON.stringify(g.broadcasts), note: g.note, odds: g.odds ? JSON.stringify(g.odds) : null, extra: JSON.stringify(extra), now,
        });
      }
    });
  }

  const day = (sql: string, ...params: (string | number)[]): string | null =>
    ((db.prepare(sql).get(...params) as Row | undefined)?.d as string | null | undefined) ?? null;

  /** The highlight's game: by day (either way round; the nth for a doubleheader), by week, or by upload time. */
  function findHighlightGame(m: HighlightMatch, published: string): string | null {
    const [a, b] = m.teams;
    const pair = '((home = ? AND away = ?) OR (home = ? AND away = ?))';
    if (m.day) {
      const all = db.prepare(`SELECT id FROM games WHERE day = ? AND ${pair} ORDER BY start`).all(m.day, a, b, b, a) as Row[];
      const g = all[(m.game ?? 1) - 1] ?? all[0];
      return g ? String(g.id) : null;
    }
    if (m.week) {
      const g = db.prepare(`SELECT id FROM games WHERE season = ? AND season_type = ? AND week = ? AND ${pair}`).get(m.week.season, m.week.seasonType, m.week.week, a, b, b, a) as Row | undefined;
      return g ? String(g.id) : null;
    }
    const since = new Date(Date.parse(published) - 4 * 86_400_000).toISOString();
    const g = db.prepare(`SELECT id FROM games WHERE ${pair} AND start <= ? AND start >= ? ORDER BY start DESC LIMIT 1`).get(a, b, b, a, published, since) as Row | undefined;
    return g ? String(g.id) : null;
  }

  return {
    db,
    games,
    PLAYED,
    saveGames,

    /**
     * Drops games still to play in a month (YYYY-MM) after day `after` that its latest schedule no longer has: called
     * off, or a playoff game that wasn't needed. A game moved to another month comes back with that month.
     */
    dropUnlisted(month: string, after: string, listed: G[]): void {
      db.prepare(`DELETE FROM games WHERE state = 'pre' AND substr(day, 1, 7) = ? AND day > ?
                  AND id NOT IN (SELECT value FROM json_each(?)) AND id NOT IN (SELECT game_id FROM highlights)
                  AND id NOT IN (SELECT game_id FROM team_box)`).run(month, after, JSON.stringify(listed.map((g) => g.id)));
    },

    /** When a game was last saved (ISO): a stand-in for the last fetch, since frozen games aren't rewritten. */
    lastSavedAt: () => day('SELECT MAX(updated_at) AS d FROM games'),
    gameById: (id: string): G | null => games('WHERE g.id = ?', id)[0] ?? null,
    gamesOnDay: (d: string) => games('WHERE g.day = ? ORDER BY g.start, g.id', d),
    /** The first day after `d` that has games, or null at the end of the stored schedule. */
    nextGameDay: (d: string) => day('SELECT MIN(day) AS d FROM games WHERE day > ?', d),
    /** The last day before `d` that had games. */
    lastGameDay: (d: string) => day('SELECT MAX(day) AS d FROM games WHERE day < ?', d),
    /** Days before `d` with a game not yet final: the server was off, or missed the final. */
    unfinishedDays: (d: string): string[] =>
      (db.prepare("SELECT DISTINCT day FROM games WHERE state <> 'post' AND day < ? ORDER BY day").all(d) as Row[]).map((r) => String(r.day)),
    /** The same, as weeks. */
    unfinishedWeeks: (d: string): (WeekRef & { season: number })[] =>
      (db.prepare(`SELECT DISTINCT season, season_type AS t, week AS w FROM games WHERE state <> 'post' AND week IS NOT NULL AND day < ?
                   ORDER BY season, season_type, week`).all(d) as Row[]).map((r) => ({ season: Number(r.season), seasonType: Number(r.t), week: Number(r.w) })),
    /** A team's games in a season, preseason left out. */
    gamesForTeam: (team: string, season: number) =>
      games('WHERE g.season = ? AND g.season_type <> 1 AND (g.home = ? OR g.away = ?) ORDER BY g.start', season, team, team),
    /** Every game of a season with this season type (3: the postseason), in order. */
    /** Seasons with postseason games stored, newest first. */
    postseasonSeasons: (): number[] =>
      (db.prepare('SELECT DISTINCT season FROM games WHERE season_type = 3 ORDER BY season DESC').all() as Row[]).map((r) => Number(r.season)),
    gamesOfType: (season: number, seasonType: number) => games('WHERE g.season = ? AND g.season_type = ? ORDER BY g.start', season, seasonType),

    gamesInWeek: (season: number, w: WeekRef) =>
      games('WHERE g.season = ? AND g.season_type = ? AND g.week = ? ORDER BY g.start, g.id', season, w.seasonType, w.week),
    saveByes(season: number, w: WeekRef, teams: string[]): void {
      tx(() => {
        db.prepare('DELETE FROM byes WHERE season = ? AND season_type = ? AND week = ?').run(season, w.seasonType, w.week);
        const ins = db.prepare('INSERT OR IGNORE INTO byes (season, season_type, week, team) VALUES (?, ?, ?, ?)');
        for (const t of teams) ins.run(season, w.seasonType, w.week, t);
      });
    },
    byesInWeek: (season: number, w: WeekRef): string[] =>
      (db.prepare('SELECT team FROM byes WHERE season = ? AND season_type = ? AND week = ? ORDER BY team').all(season, w.seasonType, w.week) as Row[]).map((r) => String(r.team)),
    /**
     * The week the site opens on: the earliest week with a game not yet final, so results stay up
     * until the next week kicks off. With nothing left to play, the last week stored.
     */
    currentWeek(season: number): WeekRef | null {
      const open = db.prepare(`SELECT season_type AS t, week AS w FROM games WHERE season = ? AND season_type IN (2, 3) AND week IS NOT NULL
                               AND state <> 'post' AND detail NOT LIKE 'Postponed%' AND detail NOT LIKE 'Canceled%'
                               ORDER BY season_type, week LIMIT 1`).get(season) as Row | undefined;
      const last = db.prepare(`SELECT season_type AS t, week AS w FROM games WHERE season = ? AND season_type IN (2, 3) AND week IS NOT NULL
                               ORDER BY season_type DESC, week DESC LIMIT 1`).get(season) as Row | undefined;
      const r = open ?? last;
      return r ? { seasonType: Number(r.t), week: Number(r.w) } : null;
    },

    /** Finished games whose box we haven't fetched yet. */
    /** The newest finished game stored before cities were kept. */
    gameNeedingPlace: (): G | null => games("WHERE state = 'post' AND venue IS NOT NULL AND place IS NULL ORDER BY start DESC LIMIT 1")[0] ?? null,
    /**
     * Adds the cities of finished games, which saveGames leaves alone, from the day or week `asked`
     * is in. Any the source has no city for are marked (as '') so they aren't asked for again.
     */
    savePlaces(list: G[], asked: G): void {
      tx(() => {
        const set = db.prepare('UPDATE games SET place = ? WHERE id = ? AND place IS NULL');
        for (const g of list) set.run(g.place ?? '', g.id);
        set.run('', asked.id);
      });
    },
    /** Finished games whose closing line hasn't been fetched, newest first. */
    gamesNeedingOdds: (limit: number): G[] => games(`WHERE ${PLAYED} AND odds_done = 0 ORDER BY start DESC LIMIT ?`, limit),
    /** Saves a finished game's closing line. Null (none posted) keeps the last pregame odds. */
    saveClosingOdds(gameId: string, odds: Odds | null): void {
      db.prepare('UPDATE games SET odds = COALESCE(?, odds), odds_done = 1 WHERE id = ?').run(odds && JSON.stringify(odds), gameId);
    },
    gamesNeedingBox: (): string[] =>
      (db.prepare(`SELECT id FROM games WHERE state = 'post' AND detail NOT LIKE 'Postponed%' AND detail NOT LIKE 'Canceled%'
                   AND box_done = 0 ORDER BY start`).all() as Row[]).map((r) => String(r.id)),
    saveBox(gameId: string, box: TeamBox[]): void {
      tx(() => {
        const ins = db.prepare('INSERT OR REPLACE INTO team_box (game_id, team, stats, groups) VALUES (?, ?, ?, ?)');
        for (const b of box) ins.run(gameId, b.team, JSON.stringify(b.stats), JSON.stringify(b.groups));
        db.prepare('UPDATE games SET box_done = 1 WHERE id = ?').run(gameId);
      });
    },
    boxFor: (gameId: string): TeamBox[] =>
      (db.prepare('SELECT team, stats, groups FROM team_box WHERE game_id = ?').all(gameId) as Row[]).map((r) => ({
        team: String(r.team),
        stats: JSON.parse(String(r.stats)) as Record<string, string>,
        groups: JSON.parse(String(r.groups)) as TeamBox['groups'],
      })),
    /** This team's box stats for each of its games that has a box, by game id. */
    teamStatsBySeason(team: string, season: number): Record<string, Record<string, string>> {
      const rows = db.prepare('SELECT b.game_id, b.stats FROM team_box b JOIN games g ON g.id = b.game_id WHERE b.team = ? AND g.season = ?').all(team, season) as Row[];
      return Object.fromEntries(rows.map((r) => [String(r.game_id), JSON.parse(String(r.stats)) as Record<string, string>]));
    },

    saveStandings(d: string, rows: S[]): void {
      tx(() => {
        const ins = db.prepare('INSERT OR REPLACE INTO standings (day, team, row) VALUES (?, ?, ?)');
        for (const s of rows) ins.run(d, s.team, JSON.stringify(s));
      });
    },
    /** The snapshot for a day, or the latest one at or before it. Rows in seed order. */
    standingsAt(d?: string): { day: string | null; rows: S[] } {
      const at = d ? day('SELECT MAX(day) AS d FROM standings WHERE day <= ?', d) : day('SELECT MAX(day) AS d FROM standings');
      if (!at) return { day: null, rows: [] };
      const rows = (db.prepare('SELECT row FROM standings WHERE day = ?').all(at) as Row[])
        .map((r) => JSON.parse(String(r.row)) as S)
        .sort((a, b) => a.seed - b.seed);
      return { day: at, rows };
    },

    /** Attaches a matched YouTube upload to its game. Returns false when no stored game matches. */
    saveHighlight(m: HighlightMatch, u: { videoId: string; title: string; published: string }): boolean {
      const id = findHighlightGame(m, u.published);
      if (!id) return false;
      db.prepare('INSERT OR REPLACE INTO highlights (game_id, kind, video_id, title, published) VALUES (?, ?, ?, ?, ?)').run(id, m.kind, u.videoId, u.title, u.published);
      return true;
    },
    highlightsFor: (gameId: string): Highlight[] =>
      (db.prepare("SELECT kind, video_id, title FROM highlights WHERE game_id = ? ORDER BY kind = 'extended'").all(gameId) as Row[]).map((r) => ({
        videoId: String(r.video_id),
        kind: r.kind as Highlight['kind'],
        title: String(r.title),
      })),
    /** The earliest day with a finished game that has no full highlights yet: how far back to look. */
    oldestMissingHighlightDay: () =>
      day(`SELECT MIN(day) AS d FROM games g WHERE ${PLAYED} AND NOT EXISTS (SELECT 1 FROM highlights h WHERE h.game_id = g.id AND h.kind = 'full')`),
    /** Finished games with no full highlights, oldest first. */
    gamesMissingHighlights: () =>
      games(`WHERE ${PLAYED.replaceAll(/\b(state|season_type|detail)\b/g, 'g.$1')} AND NOT EXISTS (SELECT 1 FROM highlights h WHERE h.game_id = g.id AND h.kind = 'full') ORDER BY g.day`),
    countFinishedGames: () => Number((db.prepare(`SELECT COUNT(*) AS n FROM games WHERE ${PLAYED}`).get() as Row).n),

    /** Every channel upload seen, matched or not, so the matcher can be improved and rerun without spending quota. */
    uploads: createUploadStore(db),
    /** YouTube Data API quota: 2,000 of the free 10,000 units a day, counted in the database. */
    quota: createQuota(db, 2000),
  };
}

export type Store<G extends Game = Game, S extends StandingBase = StandingBase> = ReturnType<typeof createStore<G, S>>;
