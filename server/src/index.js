import compression from 'compression';
import cors from 'cors';
import express from 'express';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool, q } from './db.js';
import { errorHandler } from './errors.js';
import { CATALOG_DIR, imageIdFrom, UPLOADS_DIR } from './files.js';
import { migrate } from './migrate.js';
import { admin } from './admin.js';
import { api } from './routes.js';
import { docs } from './docs.js';
import { releaseUnpaid } from './stock.js';
import { applyHours } from './shopExtras.js';
import { fillMissingNames } from './migrate.js';
import { releases } from './releases.js';

const app = express();
app.disable('x-powered-by');
// Behind a hosting proxy (Render etc.) set TRUST_PROXY=1 so https URLs and client IPs are right.
app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || true : 'loopback');
app.use(compression());
app.use(cors());
app.use(express.json({ limit: '200kb' }));

app.get('/health', async (_req, res) => {
  await pool.query('select 1');
  res.json({ ok: true });
});

const staticOpts = { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' };
app.use('/uploads', express.static(UPLOADS_DIR, staticOpts));
app.use('/catalog', express.static(CATALOG_DIR, staticOpts));

/** Uploaded photos stored in PostgreSQL. Ids are random and never reused, so cache forever. */
app.get('/img/:file', async (req, res, next) => {
  try {
    const id = imageIdFrom(`img/${req.params.file}`);
    if (!id) return res.status(404).end();
    const { rows } = await q('select mime, bytes from images where id = $1', [id]);
    if (!rows[0]) return res.status(404).end();
    res.set('Content-Type', rows[0].mime);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(rows[0].bytes);
  } catch (e) {
    next(e);
  }
});
app.use(releases);
app.use('/api/admin', admin);
app.use('/api', docs);
app.use('/api', api, (_req, res) => res.status(404).json({ error: 'not_found' }));

// Production web app (built with `npm run web:build` in the project root). Pre-built, so it
// opens instantly — unlike the development bundler, which compiles everything on first visit.
const WEB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
if (existsSync(path.join(WEB_DIR, 'index.html'))) {
  app.use(
    express.static(WEB_DIR, {
      index: 'index.html',
      setHeaders: (res, file) => {
        // Hashed bundles never change; HTML must always be fresh.
        res.setHeader('Cache-Control', /[.-][0-9a-f]{16,}\./.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }),
  );
  // Client-side routes (e.g. /owner/products) all load the same page.
  app.use((req, res, next) => {
    if (req.method !== 'GET' || !req.accepts('html')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(WEB_DIR, 'index.html'));
  });
}

app.use((_req, res) => res.status(404).json({ error: 'not_found' }));
app.use(errorHandler);

const port = Number(process.env.PORT || 5050);
function portError(err) {
  if (err.code === 'EADDRINUSE') {
    console.error(`
✖ Port ${port} is already in use — the Nearby Shops API is probably already running.`);
    console.error(`  Use that one, or stop it first (close its terminal / Ctrl+C).
`);
  } else {
    console.error(err);
  }
  process.exit(1);
}

// Create / update tables and seed the catalogue before accepting requests.
await migrate();

// Express 5 passes listen errors (e.g. port in use) to this callback.
const server = app.listen(port, (err) => {
  if (err) return portError(err);
  const lan = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => `http://${i.address}:${port}`);
  console.log(`Nearby Shops API on http://localhost:${port}  (phone: ${lan.join(', ') || 'no LAN address'})`);
  if (existsSync(path.join(WEB_DIR, 'index.html'))) console.log(`Web app (production build) on http://localhost:${port}`);
});
server.on('error', portError);

// Online orders nobody paid for within 30 minutes are cancelled and their stock goes back.
setInterval(() => releaseUnpaid().catch((e) => console.error('releaseUnpaid', e.message)), 5 * 60_000).unref();
// Opening hours: open/close shops at the times their owners set (checked every minute).
setInterval(() => applyHours().catch((e) => console.error('applyHours', e.message)), 60_000).unref();
// Products saved before names were translated get their other-language names once.
setTimeout(() => fillMissingNames().catch((e) => console.error('fillMissingNames', e.message)), 5_000).unref();

// Render's free plan sleeps after 15 idle minutes (the next visitor then waits ~30-50 s on a
// "waking up" page). A request through the public URL every 10 minutes keeps it awake;
// the free 750 hours/month cover one service running all month.
if (process.env.RENDER_EXTERNAL_URL) {
  const ping = () => fetch(`${process.env.RENDER_EXTERNAL_URL}/health`).catch(() => {});
  setInterval(ping, 10 * 60_000).unref();
}
