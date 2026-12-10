/**
 * YouTube Data API quota guard. The free quota is 10,000 units a day, reset at midnight Pacific.
 * We allow ourselves `budget` of it, count every unit, and stop calling until the reset if the
 * budget runs out or YouTube says the quota is exceeded. Visitors never cause calls: only the
 * scheduler and the CLI do, so usage does not grow with traffic.
 */
import type { DatabaseSync } from 'node:sqlite';

export class QuotaError extends Error {}

export interface Quota {
  /** Call before each request. Throws QuotaError when we must not call today. */
  spend(units: number): void;
  /** YouTube said the quota is exceeded: stop until the reset. */
  block(): void;
  usageToday(): { day: string; units: number; blocked: boolean; budget: number };
}

const pacificDay = (at = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

export function createQuota(db: DatabaseSync, budget = 2000): Quota {
  db.exec(`CREATE TABLE IF NOT EXISTS api_usage (day TEXT PRIMARY KEY, units INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0)`);

  const today = (): { units: number; blocked: boolean } => {
    const r = db.prepare('SELECT units, blocked FROM api_usage WHERE day = ?').get(pacificDay()) as { units: number; blocked: number } | undefined;
    return { units: r?.units ?? 0, blocked: Boolean(r?.blocked) };
  };

  return {
    spend(units) {
      const t = today();
      if (t.blocked) throw new QuotaError('YouTube quota paused until midnight Pacific');
      if (t.units + units > budget) throw new QuotaError(`YouTube daily budget (${budget} units) used up`);
      db.prepare('INSERT INTO api_usage (day, units) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET units = units + excluded.units').run(pacificDay(), units);
    },
    block() {
      db.prepare('INSERT INTO api_usage (day, blocked) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET blocked = 1').run(pacificDay());
    },
    usageToday: () => ({ day: pacificDay(), ...today(), budget }),
  };
}
