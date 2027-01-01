// Builds ygg-sports into site/dist: the front page, and each sport's own app in a folder (/nba/, /nfl/ …).
import { execFile } from 'node:child_process';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = resolve(import.meta.dirname, '..');
const dist = join(import.meta.dirname, 'dist');
const env = { ...process.env, VITE_YGG_SPORTS: '1' };

await run('npx', ['vite', 'build', '--config', 'site/vite.config.ts'], { cwd: root, env });
console.log('built the front page');

async function sport(slug) {
  const out = join(dist, slug);
  await run('npx', ['vite', 'build', '--base', `/${slug}/`, '--outDir', out, '--emptyOutDir'], { cwd: resolve(root, `../ygg-${slug}/apps/web`), env });
  // One app on the phone, whichever page it was added from: the front page's manifest, icon and name.
  const html = join(out, 'index.html');
  const swap = (s, from, to) => {
    if (!s.includes(from)) throw new Error(`${slug}: no ${from} in index.html`);
    return s.replace(from, to);
  };
  let s = await readFile(html, 'utf8');
  s = swap(s, `"/${slug}/manifest.webmanifest"`, '"/manifest.webmanifest"');
  s = swap(s, `"/${slug}/apple-touch-icon.png"`, '"/apple-touch-icon.png"');
  s = swap(s, `title" content="ygg-${slug}"`, 'title" content="ygg-sports"');
  await writeFile(html, s);
  for (const f of ['manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png']) await rm(join(out, f), { force: true });
  console.log(`built ${slug}`);
}

const slugs = ['nfl', 'ncaaf', 'nba', 'mlb', 'nhl', 'mls'];
// Three at a time: quick, without taking the whole computer.
await Promise.all([0, 1, 2].map(async (lane) => {
  for (let i = lane; i < slugs.length; i += 3) await sport(slugs[i]);
}));
