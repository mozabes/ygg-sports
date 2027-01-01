import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Connect, type Plugin } from 'vite';
import { SPORTS } from '../src/core/sports';

// Each sport's server: the live site, or with LOCAL=1 the one running here.
const PORTS: Record<string, number> = { nba: 4001, nfl: 4002, mlb: 4003, nhl: 4004, ncaaf: 4005, mls: 4006 };
const slugs = SPORTS.map((s) => s.name.toLowerCase());
const proxy = Object.fromEntries(
  SPORTS.map((s, i) => [
    `/${slugs[i]}/api`,
    { target: process.env.LOCAL ? `http://127.0.0.1:${PORTS[slugs[i]!]}` : s.url, changeOrigin: true, rewrite: (p: string) => p.slice(slugs[i]!.length + 1) },
  ]),
);

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };

/** Serves the sports built into dist/<sport>/ (`npm run build`), as nginx does on the real site. */
const sports = (): Plugin => {
  const serve: Connect.NextHandleFunction = (req, res, next) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]!);
    const slug = slugs.find((s) => path === `/${s}` || path.startsWith(`/${s}/`));
    if (!slug || path.includes('..') || path.startsWith(`/${slug}/api/`)) return next();
    const dist = join(import.meta.dirname, 'dist');
    const file = extname(path) && existsSync(join(dist, path)) ? path : `/${slug}/index.html`;
    readFile(join(dist, file)).then(
      (body) => res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream').end(body),
      () => next(),
    );
  };
  return {
    name: 'sports',
    configureServer: (s) => void s.middlewares.use(serve),
    configurePreviewServer: (s) => void s.middlewares.use(serve),
  };
};

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), sports()],
  define: { 'import.meta.env.VITE_YGG_SPORTS': '"1"' },
  server: { port: 5208, strictPort: true, host: true, proxy },
  preview: { port: 5208, strictPort: true, proxy },
  // ygg-ui and the six apps are sibling folders with their own node_modules; keep one copy of each shared package.
  resolve: { dedupe: ['react', 'react-dom', 'react-router', '@mozabes/ygg-ui', '@tanstack/react-query'] },
});
