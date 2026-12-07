import { readFile } from 'node:fs/promises';

import { pool } from './db.js';
import { encrypt, reKey } from './vault.js';

/**
 * Brings the database up to date on every start (the schema is idempotent) and fills the
 * product catalogue the first time. This is what sets up a brand-new hosted database.
 */
export async function migrate() {
  await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  // v9: move any plain UPI IDs into the encrypted column.
  const plain = await pool.query('select id, upi_id from shops where upi_id is not null');
  for (const r of plain.rows) {
    await pool.query('update shops set upi_id_enc = $2, upi_id = null where id = $1', [r.id, encrypt(r.upi_id)]);
  }
  if (plain.rowCount) console.log(`✔ Encrypted ${plain.rowCount} UPI ID(s)`);
  // When PAYOUT_SECRET is added later: move saved details from the old key to the new one.
  const saved = await pool.query('select id, upi_id_enc, bank_account_enc from shops where upi_id_enc is not null or bank_account_enc is not null');
  let moved = 0;
  for (const r of saved.rows) {
    const upi = reKey(r.upi_id_enc);
    const bank = reKey(r.bank_account_enc);
    if (!upi && !bank) continue;
    await pool.query('update shops set upi_id_enc = coalesce($2, upi_id_enc), bank_account_enc = coalesce($3, bank_account_enc) where id = $1', [r.id, upi, bank]);
    moved++;
  }
  if (moved) console.log(`✔ Re-encrypted payout details for ${moved} shop(s) with PAYOUT_SECRET`);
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

/**
 * Products typed in one language (e.g. "Basmati rice") get their Odia / Hindi / … names filled in
 * once. Runs in the background after start; products that can't be translated are left as they are.
 */
export async function fillMissingNames() {
  const { fillNames } = await import('./translate.js');
  const { bumpProducts } = await import('./pulse.js');
  const { rows } = await pool.query(
    `select id, names, primary_lang from products
      where not (names ? 'or' and names ? 'hi' and names ? 'en') or names->>'or' ~ '^[ -~]+$' or names->>'hi' ~ '^[ -~]+$'
      limit 300`,
  );
  let n = 0;
  for (const p of rows) {
    const names = await fillNames(p.names, p.primary_lang);
    if (JSON.stringify(names) === JSON.stringify(p.names)) continue;
    await pool.query('update products set names = $2 where id = $1', [p.id, names]);
    n++;
  }
  if (n) {
    bumpProducts();
    console.log(`✔ Translated names of ${n} product(s)`);
  }
}
