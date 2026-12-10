import type { DatabaseSync } from 'node:sqlite';
import type { Upload } from './youtube';

/** Every upload seen on the league's channel, matched to games or not, so matching can be rerun offline. */
export interface UploadStore {
  /** Adds new uploads; returns how many were new. */
  save(list: Upload[]): number;
  all(): Upload[];
  /** The oldest stored upload's publish time, or null. */
  oldest(): string | null;
}

export function createUploadStore(db: DatabaseSync): UploadStore {
  db.exec(`CREATE TABLE IF NOT EXISTS yt_uploads (video_id TEXT PRIMARY KEY, title TEXT NOT NULL, published TEXT NOT NULL)`);
  return {
    save(list) {
      const ins = db.prepare('INSERT OR IGNORE INTO yt_uploads (video_id, title, published) VALUES (?, ?, ?)');
      let n = 0;
      db.exec('BEGIN');
      try {
        for (const u of list) n += Number(ins.run(u.videoId, u.title, u.published).changes);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return n;
    },
    all: () =>
      (db.prepare('SELECT video_id, title, published FROM yt_uploads ORDER BY published').all() as Record<string, unknown>[]).map((r) => ({
        videoId: String(r.video_id),
        title: String(r.title),
        published: String(r.published),
      })),
    oldest: () => ((db.prepare('SELECT MIN(published) AS p FROM yt_uploads').get() as { p: string | null } | undefined)?.p ?? null),
  };
}
