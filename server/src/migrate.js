import { readFile } from 'node:fs/promises';

import { pool } from './db.js';

/**
 * Brings the database up to date on every start (the schema is idempotent) and fills the
 * product catalogue the first time. This is what sets up a brand-new hosted database.
 */
export async function migrate() {
  await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  const { rows } = await pool.query('select count(*)::int as n from catalog_items');
  if (rows[0].n > 0) return;
  const items = JSON.parse(await readFile(new URL('../db/catalog.json', import.meta.url), 'utf8'));
  for (const c of items) {
    await pool.query(
      `insert into catalog_items (key, category, names, aliases, unit, unit_qty, default_price, shelf_days, image_path, image_credit, image_source_url)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) on conflict (key) do nothing`,
      [c.key, c.category, c.names, c.aliases, c.unit, c.unit_qty, c.default_price, c.shelf_days, c.image_path, c.image_credit, c.image_source_url],
    );
  }
  console.log(`✔ Catalogue seeded with ${items.length} items`);
}
