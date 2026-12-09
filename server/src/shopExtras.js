import { z } from 'zod';

import { q } from './db.js';
import { HttpError } from './errors.js';
import { bumpShops } from './pulse.js';
import { CATEGORIES, categoryField } from './schemas.js';
import { fillNames } from './translate.js';

/**
 * Things a shop sets beyond its products:
 *   - categories: built-in ones live in the app; the admin adds more (e.g. Tailor). A new owner
 *     whose kind of shop isn't listed picks "Other" and types it; the admin then adds that category
 *     and moves the shop into it.
 *   - opening hours: one or more time ranges every day (06:00–14:00, 15:00–21:00). With
 *     `hours_auto` on, the shop opens and closes by itself at those times; the owner can still
 *     switch it by hand in between (the timer only acts when a range starts or ends).
 *   - urgent service: options like "within 30 min +₹20" or "within 1 day +10%" the customer can pick.
 * All times are India time.
 */

export const OTHER = 'other';
const KEY_RE = /^[a-z][a-z0-9_]{1,30}$/;
/** Built-in or admin-added (active) category, or "other". */
export async function isCategory(key) {
  if (key === OTHER || CATEGORIES.includes(key)) return true;
  const { rowCount } = await q('select 1 from shop_categories where key = $1 and active', [key]);
  return rowCount > 0;
}

// ------------------------------------------------------------------ opening hours

const minutesOf = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Minutes since midnight, India time. */
export function nowIstMinutes(d = new Date()) {
  const ist = new Date(d.getTime() + 330 * 60_000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}
/** Inside any range (a range like 20:00–02:00 runs past midnight). */
export function inHours(hours, at = nowIstMinutes()) {
  if (!hours?.length) return false;
  return hours.some(({ from, to }) => {
    const a = minutesOf(from);
    const b = minutesOf(to);
    return a < b ? at >= a && at < b : at >= a || at < b;
  });
}

/** Runs every minute: opens/closes shops whose hours just started or ended. */
export async function applyHours() {
  const { rows } = await q('select id, hours, hours_state, is_open from shops where hours_auto and hours is not null');
  let changed = 0;
  for (const s of rows) {
    const want = inHours(s.hours);
    if (s.hours_state === want) continue; // nothing started or ended: leave any manual switch alone
    await q('update shops set hours_state = $2, is_open = $2 where id = $1', [s.id, want]);
    if (s.is_open !== want) changed++;
  }
  if (changed) bumpShops();
}

// ------------------------------------------------------------------ urgent service

export function expressFee(option, itemsTotal) {
  if (!option) return 0;
  const f = option.fee_type === 'percent' ? (itemsTotal * option.fee) / 100 : option.fee;
  return Math.round(f * 100) / 100;
}

// ------------------------------------------------------------------ routes

/** Public: admin-added categories (the app has the built-in ones). */
export function publicCategoryRoutes(api, ah) {
  api.get(
    '/categories',
    ah(async (_req, res) => {
      const { rows } = await q('select key, names, icon from shop_categories where active order by sort, created_at');
      res.set('Cache-Control', 'public, max-age=60');
      res.json(rows);
    }),
  );
}

const newCategorySchema = z.object({
  name: z.string().trim().min(2).max(40),
  icon: z.string().trim().max(60).optional(),
  /** Shops waiting in "Other" to move into the new category. */
  shop_ids: z.array(z.uuid()).max(500).optional(),
});
const categoryPatchSchema = z.object({ active: z.boolean().optional(), icon: z.string().trim().max(60).optional(), name: z.string().trim().min(2).max(40).optional() });

export function adminCategoryRoutes(admin, ah) {
  /** Added categories, and shops in "Other" with what their owners typed. */
  admin.get(
    '/categories',
    ah(async (_req, res) => {
      const cats = await q(
        `select c.key, c.names, c.icon, c.active, c.created_at,
                (select count(*)::int from shops s where s.category = c.key) as shop_count
           from shop_categories c order by c.sort, c.created_at`,
      );
      const waiting = await q(
        `select id, name, owner_name, mobile, address, category_request, created_at
           from shops where category = $1 order by created_at desc limit 300`,
        [OTHER],
      );
      res.json({ builtin: CATEGORIES, categories: cats.rows, waiting: waiting.rows });
    }),
  );

  admin.post(
    '/categories',
    ah(async (req, res) => {
      const b = newCategorySchema.parse(req.body);
      const key = b.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || '';
      const safeKey = KEY_RE.test(key) ? key : `cat_${Date.now().toString(36)}`;
      if (CATEGORIES.includes(safeKey) || safeKey === OTHER) throw new HttpError(409, 'category_exists');
      const names = await fillNames({ en: b.name }, 'en').catch(() => ({ en: b.name }));
      const { rows } = await q(
        `insert into shop_categories (key, names, icon) values ($1, $2, $3)
         on conflict (key) do update set active = true, names = excluded.names, icon = excluded.icon
         returning *`,
        [safeKey, names, b.icon || 'storefront-outline'],
      );
      if (b.shop_ids?.length) {
        await q('update shops set category = $1, category_request = null where id = any($2::uuid[]) and category = $3', [safeKey, b.shop_ids, OTHER]);
      }
      bumpShops();
      res.status(201).json(rows[0]);
    }),
  );

  admin.patch(
    '/categories/:key',
    ah(async (req, res) => {
      const b = categoryPatchSchema.parse(req.body);
      const cur = (await q('select * from shop_categories where key = $1', [req.params.key])).rows[0];
      if (!cur) throw new HttpError(404, 'not_found');
      const names = b.name ? await fillNames({ en: b.name }, 'en').catch(() => ({ en: b.name })) : cur.names;
      const { rows } = await q('update shop_categories set active = $2, icon = $3, names = $4 where key = $1 returning *', [
        cur.key,
        b.active ?? cur.active,
        b.icon ?? cur.icon,
        names,
      ]);
      bumpShops();
      res.json(rows[0]);
    }),
  );

  /** Moves one shop into a category (e.g. out of "Other"). */
  admin.post(
    '/shops/:id/category',
    ah(async (req, res) => {
      const { category } = z.object({ category: categoryField }).parse(req.body);
      if (category === OTHER || !(await isCategory(category))) throw new HttpError(400, 'unknown_category');
      const { rowCount } = await q('update shops set category = $2, category_request = null where id = $1', [req.params.id, category]);
      if (!rowCount) throw new HttpError(404, 'not_found');
      bumpShops();
      res.json({ ok: true });
    }),
  );
}
