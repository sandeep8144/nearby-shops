// Loads the product catalogue into Postgres and downloads a free-licensed photo for each item
// into server/public/catalog/. Photos are the lead image of the item's English Wikipedia
// article, used only when the Wikimedia Commons file is CC0 / CC BY / CC BY-SA / public domain.
//
// Usage (from server/):  npm run seed:catalog        (add -- --dry-run to only check photos)
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { DICTIONARY } from '../../src/lib/catalog.ts';
import { pool } from '../src/db.js';
import { CATALOG_DIR } from '../src/files.js';

const DRY = process.argv.includes('--dry-run');
const FORCE = process.argv.includes('--force'); // re-download photos that already exist
const UA = 'NearbyShopsCatalogSeeder/1.0 (product catalogue image import)';
const FREE = /^(cc0|cc[- ]by(-sa)?([- ][\d.]+)?|public domain|pd)/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stripHtml = (s = '') => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

async function getJson(url) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    const retry = Number(res.headers.get('retry-after'));
    await sleep(retry > 0 ? retry * 1000 : 2000 * 2 ** attempt);
  }
  throw new Error(`request failed: ${url}`);
}

async function findPhoto(title) {
  const summary = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  const src = summary?.originalimage?.source ?? summary?.thumbnail?.source;
  if (!src) return { error: 'no lead image' };
  const m = src.match(/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/);
  if (!m) return { error: 'lead image is not on Wikimedia Commons' };
  const file = decodeURIComponent(m[1]);
  const info = await getJson(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=800&titles=${encodeURIComponent('File:' + file)}`,
  );
  const ii = info && Object.values(info.query?.pages ?? {})[0]?.imageinfo?.[0];
  if (!ii) return { error: 'no Commons file info' };
  const meta = ii.extmetadata ?? {};
  const license = stripHtml(meta.LicenseShortName?.value);
  if (!FREE.test(license)) return { error: `licence not free: ${license || 'unknown'}` };
  if (!/^image\/(jpeg|png|webp)$/.test(ii.mime)) return { error: `unsupported type ${ii.mime}` };
  let artist = stripHtml(meta.Artist?.value) || 'Unknown author';
  if (artist.length > 60) artist = artist.slice(0, 57).trimEnd() + '…';
  return { url: ii.thumburl ?? ii.url, mime: ii.mime, sourceUrl: ii.descriptionurl, credit: `${artist} · ${license} · Wikimedia Commons` };
}

const skipped = [];
for (const item of DICTIONARY) {
  const row = {
    key: item.key,
    category: item.category,
    names: item.names,
    aliases: item.aliases ?? [],
    unit: item.unit,
    unit_qty: item.unitQty,
    default_price: item.price,
    shelf_days: item.shelfDays ?? null,
    image_path: null,
    image_credit: null,
    image_source_url: null,
  };

  // Keep an existing photo unless --force.
  const existing = DRY ? null : (await pool.query('select image_path, image_credit, image_source_url from catalog_items where key = $1', [item.key])).rows[0];
  if (existing?.image_path && existsSync(path.join(CATALOG_DIR, path.basename(existing.image_path))) && !FORCE) {
    Object.assign(row, existing);
  } else if (item.wiki) {
    let photo;
    try {
      photo = await findPhoto(item.wiki);
    } catch (e) {
      photo = { error: String(e.message ?? e) };
    }
    if (photo.error) skipped.push(`${item.key}: ${photo.error}`);
    else if (DRY) console.log(`✔ ${item.key.padEnd(12)} ${photo.credit}`);
    else {
      const img = await fetch(photo.url, { headers: { 'User-Agent': UA } });
      if (!img.ok) skipped.push(`${item.key}: download failed (${img.status})`);
      else {
        const ext = photo.mime === 'image/png' ? 'png' : photo.mime === 'image/webp' ? 'webp' : 'jpg';
        await writeFile(path.join(CATALOG_DIR, `${item.key}.${ext}`), Buffer.from(await img.arrayBuffer()));
        row.image_path = `catalog/${item.key}.${ext}`;
        row.image_credit = photo.credit;
        row.image_source_url = photo.sourceUrl;
      }
    }
    await sleep(1200); // be polite to the Wikimedia APIs
  } else {
    skipped.push(`${item.key}: no wiki title`);
  }

  if (!DRY) {
    await pool.query(
      `insert into catalog_items (key, category, names, aliases, unit, unit_qty, default_price, shelf_days, image_path, image_credit, image_source_url)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       on conflict (key) do update set category = excluded.category, names = excluded.names, aliases = excluded.aliases,
         unit = excluded.unit, unit_qty = excluded.unit_qty, default_price = excluded.default_price, shelf_days = excluded.shelf_days,
         image_path = excluded.image_path, image_credit = excluded.image_credit, image_source_url = excluded.image_source_url`,
      [row.key, row.category, row.names, row.aliases, row.unit, row.unit_qty, row.default_price, row.shelf_days, row.image_path, row.image_credit, row.image_source_url],
    );
    console.log(`${row.image_path ? '✔' : '•'} ${row.key}`);
  }
}

console.log(`\n${DICTIONARY.length} catalogue items saved. ${skipped.length} without a photo.`);
if (skipped.length) console.log('  ' + skipped.join('\n  '));
await pool.end();
