import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Router } from 'express';

/**
 * Permanent download links for the Android apps, so the link you share never changes:
 *   /download        → newest Nearby Shops APK
 *   /download/admin  → newest Nearby Shops Admin APK
 * and /api/app-version, which the apps check to offer a new APK when one is needed.
 * After a new APK build, put its link and versionCode in server/releases.json and push.
 */
const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'releases.json');
const VARIANTS = ['main', 'admin'];

function latest(variant) {
  try {
    return JSON.parse(readFileSync(FILE, 'utf8'))[variant] ?? null;
  } catch {
    return null;
  }
}

export const releases = Router();

releases.get(['/download', '/download/:variant'], (req, res) => {
  const variant = req.params.variant ?? 'main';
  const r = VARIANTS.includes(variant) ? latest(variant) : null;
  if (!r?.url) return res.status(404).type('text').send('No download available');
  res.set('Cache-Control', 'no-store');
  res.redirect(302, r.url);
});

releases.get('/api/app-version', (req, res) => {
  const variant = VARIANTS.includes(req.query.variant) ? req.query.variant : 'main';
  const r = latest(variant);
  res.set('Cache-Control', 'no-store');
  res.json({ versionCode: r?.versionCode ?? 0, download: `/download${variant === 'main' ? '' : `/${variant}`}` });
});
