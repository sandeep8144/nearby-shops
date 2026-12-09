import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { Router } from 'express';

import { deviceSchema, endSession, peekToken, requireCustomer, requireOwner, startSession } from './auth.js';
import { bumpOrders, bumpProducts, bumpShops, pulse } from './pulse.js';
import { q, tx } from './db.js';
import { ah, HttpError } from './errors.js';
import { customerOwnsUpload, deleteUpload, isCatalogPath, ownsUpload, publicUrl, saveCustomerImage, saveImage, upload } from './files.js';
import { downloadPhoto, searchPhotos } from './photosearch.js';
import {
  customerLoginSchema,
  customerPatchSchema,
  customerPhotoSchema,
  customerRegisterSchema,
  loginSchema,
  nearbySchema,
  orderCreateSchema,
  orderPaySchema,
  locationSchema,
  shareSchema,
  orderStatusSchema,
  adjustSchema,
  lowStockSchema,
  pinChangeSchema,
  purchaseSchema,
  reportLinkSchema,
  reportRangeSchema,
  productSchema,
  ratingSchema,
  registerSchema,
  shopPatchSchema,
} from './schemas.js';
import { offerActive, priceWithOffer } from './offers.js';
import { deliveryFee, distanceM } from './delivery.js';
import { decrypt, maskAccount } from './vault.js';
import { changePayout, logPayout, PAYOUT_FIELDS, payoutView, settlePayout } from './payout.js';
import { changePin, checkPin, hashPin, removePin } from './pin.js';
import { adjustStock, dayRange, profitReport, recordPurchase, returnStock, setLowStock, stopCounting, takeStock } from './stock.js';
import { docLink, billNo } from './docs.js';
import { fillNames } from './translate.js';
import { applyHours, expressFee, isCategory, OTHER, publicCategoryRoutes } from './shopExtras.js';

export const api = Router();

// ------------------------------------------------------------------ helpers

const num = (v) => (v === null || v === undefined ? v : Number(v));
/** Never send encrypted payout columns; owners get their own details back (bank account masked). */
const SECRET_COLS = ['upi_id_enc', 'bank_account_enc', 'upi_id', 'payout_pin_hash', 'payout_pending'];
const shopOut = (req, s) =>
  s && {
    ...Object.fromEntries(Object.entries(s).filter(([k]) => !SECRET_COLS.includes(k))),
    photo_url: publicUrl(req, s.photo_path),
    owner_photo_url: publicUrl(req, s.owner_photo_path),
    ...('delivery_per_km' in s
      ? { delivery_per_km: num(s.delivery_per_km), delivery_min_fee: num(s.delivery_min_fee), delivery_max_km: num(s.delivery_max_km) }
      : {}),
  };
const customerOut = (req, c) => ({
  id: c.id,
  name: c.name,
  mobile: c.mobile,
  email: c.email,
  photo_url: publicUrl(req, c.photo_path),
  has_pin: !!(c.has_pin ?? c.pin_hash),
});
const productOut = (req, p, owner = false) => {
  const { search_text: _s, avg_cost, low_stock_at, ...rest } = p;
  return { ...rest, ...(owner ? { avg_cost, low_stock_at } : {}), image_url: publicUrl(req, p.image_path) };
};
const productLite = (req, p) => {
  const { avg_cost: _a, low_stock_at: _l, ...rest } = p;
  return { ...rest, price: Number(p.price), unit_qty: Number(p.unit_qty), image_url: publicUrl(req, p.image_path) };
};
const catalogOut = (req, c) => ({ ...c, image_url: publicUrl(req, c.image_path) });

/** The owner's view of their own shop, with their payout details readable. */
async function ownerShopOut(req, s) {
  const acct = decrypt(s.bank_account_enc);
  return {
    ...shopOut(req, s),
    upi_id: decrypt(s.upi_id_enc),
    bank_account_masked: maskAccount(acct),
    has_bank_account: !!acct,
    ...(await payoutView(s)),
  };
}

async function myShop(ownerId) {
  const { rows } = await q('select * from shops where owner_id = $1', [ownerId]);
  if (!rows[0]) throw new HttpError(404, 'shop_not_found');
  return rows[0];
}

/** Only the owner's own uploads or shared catalogue images may be referenced. */
async function checkImagePath(ownerId, p) {
  if (p === null || p === undefined) return;
  if (!isCatalogPath(p) && !(await ownsUpload(ownerId, p))) throw new HttpError(400, 'invalid_image');
}

/**
 * Accounts sign in with email + mobile, so a password is optional. Without one we store the
 * hash of a random secret: the account counts as registered but has no usable password.
 */
const passwordHash = (password) => bcrypt.hash(password ?? randomBytes(32).toString('hex'), 11);

// Basic brute-force protection for login: 10 failures per 15 min per IP+email.
const failures = new Map();
function tooManyAttempts(key) {
  const f = failures.get(key);
  if (!f || Date.now() - f.first > 15 * 60_000) return false;
  return f.count >= 10;
}
function recordFailure(key) {
  const f = failures.get(key);
  if (!f || Date.now() - f.first > 15 * 60_000) failures.set(key, { first: Date.now(), count: 1 });
  else f.count++;
}

// ------------------------------------------------------------------ auth

api.post(
  '/auth/register',
  ah(async (req, res) => {
    const { email, password, pin, shop, device } = registerSchema.parse(req.body);
    if (!(await isCategory(shop.category))) throw new HttpError(400, 'unknown_category');
    if (shop.category === OTHER && !shop.category_request) throw new HttpError(400, 'category_request_required');
    const hash = await passwordHash(password);
    const pinHash = pin ? await hashPin(pin) : null;
    try {
      const result = await tx(async (c) => {
        const o = await c.query('insert into owners (email, password_hash, pin_hash) values ($1, $2, $3) returning id, email, pin_hash is not null as has_pin', [
          email,
          hash,
          pinHash,
        ]);
        const owner = o.rows[0];
        const s = await c.query(
          `insert into shops (owner_id, name, category, category_request, owner_name, mobile, address, latitude, longitude)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`,
          [owner.id, shop.name, shop.category, shop.category === OTHER ? shop.category_request : null, shop.owner_name, shop.mobile, shop.address, shop.latitude, shop.longitude],
        );
        return { owner, shop: s.rows[0] };
      });
      const token = await startSession(req, 'owner', result.owner.id, device);
      res.status(201).json({ token, owner: result.owner, shop: shopOut(req, result.shop) });
    } catch (e) {
      if (e.code === '23505') throw new HttpError(409, 'email_taken');
      throw e;
    }
  }),
);

api.post(
  '/auth/login',
  ah(async (req, res) => {
    const { email, mobile, password, pin, device } = loginSchema.parse(req.body);
    const key = `${req.ip}|${email ?? mobile}`;
    if (tooManyAttempts(key)) throw new HttpError(429, 'too_many_attempts');
    // Either the email or the shop's mobile number signs in (no password needed).
    const { rows } = await q(
      `select o.id, o.email, o.password_hash, o.is_blocked, o.pin_hash, o.pin_fails, o.pin_locked_until
         from owners o left join shops s on s.owner_id = o.id
        where ($1::text is not null and o.email = $1) or ($1::text is null and s.mobile = $2)
        limit 2`,
      [email ?? null, mobile ?? null],
    );
    // One number shared by several shops can't tell them apart: ask for the email instead.
    if (!password && rows.length > 1) throw new HttpError(409, 'ambiguous_login');
    const ok = rows[0] && (password ? await bcrypt.compare(password, rows[0].password_hash) : true);
    if (!ok) {
      recordFailure(key);
      throw new HttpError(401, 'invalid_credentials');
    }
    if (rows[0].is_blocked) throw new HttpError(403, 'account_blocked');
    if (!password) await checkPin('owner', rows[0], pin);
    failures.delete(key);
    const token = await startSession(req, 'owner', rows[0].id, device);
    res.json({ token, owner: { id: rows[0].id, email: rows[0].email, has_pin: !!rows[0].pin_hash } });
  }),
);

api.get('/auth/me', requireOwner, (req, res) => res.json({ owner: { id: req.owner.id, email: req.owner.email, has_pin: req.owner.has_pin } }));

/** Owner makes (first time) or changes the 4-digit login PIN. */
api.post(
  '/auth/pin',
  requireOwner,
  ah(async (req, res) => {
    await changePin('owner', req.owner.id, pinChangeSchema.parse(req.body));
    res.json({ ok: true });
  }),
);

/** Turns the login PIN off (needs the current PIN). */
api.post(
  '/auth/pin/remove',
  requireOwner,
  ah(async (req, res) => {
    const { current_pin } = pinChangeSchema.pick({ current_pin: true }).parse(req.body);
    await removePin('owner', req.owner.id, current_pin);
    res.json({ ok: true });
  }),
);

/** Confirms the PIN (e.g. before turning on fingerprint sign-in). Wrong tries count as at sign-in. */
api.post(
  '/auth/pin/check',
  requireOwner,
  ah(async (req, res) => {
    const { pin: p } = pinChangeSchema.pick({ pin: true }).parse(req.body);
    const row = (await q('select id, pin_hash, pin_fails, pin_locked_until from owners where id = $1', [req.owner.id])).rows[0];
    if (!row.pin_hash) throw new HttpError(409, 'no_pin');
    await checkPin('owner', row, p);
    res.json({ ok: true });
  }),
);

/** Signs this device out (owner, customer or admin). */
api.post(
  '/auth/logout',
  ah(async (req, res) => {
    await endSession(req);
    res.status(204).end();
  }),
);

publicCategoryRoutes(api, ah);

// ------------------------------------------------------------------ my shop

api.get(
  '/me/shop',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    if (await settlePayout(shop.id)) return res.json(await ownerShopOut(req, await myShop(req.owner.id)));
    res.json(await ownerShopOut(req, shop));
  }),
);

const JSON_COLS = ['hours', 'express', 'cash_fee'];

api.patch(
  '/me/shop',
  requireOwner,
  ah(async (req, res) => {
    const patch = shopPatchSchema.parse(req.body);
    const shop = await myShop(req.owner.id);
    if ('photo_path' in patch) await checkImagePath(req.owner.id, patch.photo_path);
    if ('owner_photo_path' in patch) await checkImagePath(req.owner.id, patch.owner_photo_path);
    // Where customers pay: needs the payout PIN, saved encrypted, and changes wait 24 hours.
    const { payout_pin, new_payout_pin, ...rest } = patch;
    const payoutPatch = Object.fromEntries(Object.entries(rest).filter(([k]) => PAYOUT_FIELDS.includes(k)));
    const cols = Object.fromEntries(Object.entries(rest).filter(([k]) => !PAYOUT_FIELDS.includes(k)));
    if (Object.keys(payoutPatch).length) {
      await settlePayout(shop.id);
      await changePayout(req, await myShop(req.owner.id), { ...payoutPatch, payout_pin, new_payout_pin });
      bumpShops();
    }
    if ('category' in cols) {
      if (!(await isCategory(cols.category))) throw new HttpError(400, 'unknown_category');
      if (cols.category !== OTHER) cols.category_request = null;
    }
    // New hours or auto switch: let the timer set open/closed on its next run (within a minute).
    if ('hours' in cols || 'hours_auto' in cols) cols.hours_state = null;
    const keys = Object.keys(cols);
    if (keys.length === 0) return res.json(await ownerShopOut(req, await myShop(req.owner.id)));
    const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
    const val = (k) => (JSON_COLS.includes(k) && cols[k] !== null ? JSON.stringify(cols[k]) : cols[k]);
    const { rows } = await q(`update shops set ${sets} where id = $1 returning *`, [shop.id, ...keys.map(val)]);
    if ('hours' in cols || 'hours_auto' in cols) {
      await applyHours();
      rows[0] = await myShop(req.owner.id);
    }
    bumpShops();
    if ('photo_path' in patch && shop.photo_path && shop.photo_path !== patch.photo_path) await deleteUpload(shop.photo_path);
    if ('owner_photo_path' in patch && shop.owner_photo_path && shop.owner_photo_path !== patch.owner_photo_path) await deleteUpload(shop.owner_photo_path);
    res.json(await ownerShopOut(req, rows[0]));
  }),
);

/** Owner cancels a waiting payout change (e.g. one they didn't make). No PIN needed: it only keeps the old details. */
api.post(
  '/me/shop/payout/cancel',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    if (shop.payout_pending) {
      await q('update shops set payout_pending = null, payout_pending_at = null where id = $1', [shop.id]);
      await logPayout(shop.id, 'change_cancelled', req.ip);
    }
    res.json(await ownerShopOut(req, await myShop(req.owner.id)));
  }),
);

// ------------------------------------------------------------------ my products

api.get(
  '/me/products',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const { rows } = await q('select * from products where shop_id = $1 order by created_at desc', [shop.id]);
    res.json(rows.map((p) => productOut(req, p, true)));
  }),
);

api.post(
  '/me/products',
  requireOwner,
  ah(async (req, res) => {
    const p = productSchema.parse(req.body);
    await checkImagePath(req.owner.id, p.image_path);
    const shop = await myShop(req.owner.id);
    p.names = await fillNames(p.names, p.primary_lang);
    const { rows } = await q(
      `insert into products (shop_id, names, primary_lang, catalog_key, price, unit_qty, unit, expiry, in_stock, image_path, offer, ready_in_min)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning *`,
      [shop.id, p.names, p.primary_lang, await validCatalogKey(p.catalog_key), p.price, p.unit_qty, p.unit, p.expiry, p.in_stock, p.image_path, p.offer ?? null, p.ready_in_min || null],
    );
    bumpProducts();
    res.status(201).json(productOut(req, rows[0], true));
  }),
);

api.patch(
  '/me/products/:id',
  requireOwner,
  ah(async (req, res) => {
    const patch = productSchema.partial().strict().parse(req.body);
    if ('image_path' in patch) await checkImagePath(req.owner.id, patch.image_path);
    if ('catalog_key' in patch) patch.catalog_key = await validCatalogKey(patch.catalog_key);
    const shop = await myShop(req.owner.id);
    const cur = await q('select * from products where id = $1 and shop_id = $2', [req.params.id, shop.id]);
    if (!cur.rows[0]) throw new HttpError(404, 'not_found');
    if (patch.names) patch.names = await fillNames(patch.names, patch.primary_lang ?? cur.rows[0].primary_lang);
    const keys = Object.keys(patch);
    if (keys.length === 0) return res.json(productOut(req, cur.rows[0], true));
    const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
    const values = keys.map((k) => (k === 'offer' ? (patch.offer ? JSON.stringify(patch.offer) : null) : patch[k]));
    const { rows } = await q(`update products set ${sets} where id = $1 returning *`, [req.params.id, ...values]);
    bumpProducts();
    const old = cur.rows[0].image_path;
    if ('image_path' in patch && old && old !== patch.image_path) await deleteUpload(old);
    res.json(productOut(req, rows[0], true));
  }),
);

api.delete(
  '/me/products/:id',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const { rows } = await q('delete from products where id = $1 and shop_id = $2 returning image_path', [req.params.id, shop.id]);
    if (!rows[0]) throw new HttpError(404, 'not_found');
    bumpProducts();
    await deleteUpload(rows[0].image_path);
    res.status(204).end();
  }),
);

async function validCatalogKey(key) {
  if (!key) return null;
  const { rowCount } = await q('select 1 from catalog_items where key = $1', [key]);
  return rowCount ? key : null;
}

// ------------------------------------------------------------------ uploads

api.post(
  '/me/uploads',
  requireOwner,
  upload.single('file'),
  ah(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'no_file');
    const kind = ['shop', 'owner'].includes(req.query.kind) ? req.query.kind : 'product';
    const p = await saveImage(req.owner.id, req.file, kind);
    res.status(201).json({ path: p, url: publicUrl(req, p) });
  }),
);

/** Free-licensed photo search for products (see photosearch.js). */
api.get(
  '/me/photo-search',
  requireOwner,
  ah(async (req, res) => {
    const query = String(req.query.q ?? '').trim().slice(0, 80);
    if (query.length < 2) return res.json([]);
    try {
      res.json(await searchPhotos(query));
    } catch {
      throw new HttpError(502, 'photo_search_unavailable');
    }
  }),
);

/** Saves a photo chosen from the search results into this owner's photos. */
api.post(
  '/me/uploads/from-search',
  requireOwner,
  ah(async (req, res) => {
    const id = String(req.body?.id ?? '');
    const photo = await downloadPhoto(id);
    if (!photo) throw new HttpError(410, 'photo_expired');
    const p = await saveImage(req.owner.id, photo, req.body?.kind === 'shop' ? 'shop' : 'product', photo.credit);
    res.status(201).json({ path: p, url: publicUrl(req, p), credit: photo.credit });
  }),
);

// ------------------------------------------------------------------ crash reports

const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
const recentReports = new Map(); // ip -> { first, count }

/** Apps report crashes here (no login needed: a crash can happen before sign-in). */
api.post(
  '/client-errors',
  ah(async (req, res) => {
    const ip = (req.ip ?? '').replace(/^::ffff:/, '');
    const r = recentReports.get(ip);
    if (r && Date.now() - r.first < 60 * 60_000 && r.count >= 30) return res.status(429).end();
    recentReports.set(ip, r && Date.now() - r.first < 60 * 60_000 ? { ...r, count: r.count + 1 } : { first: Date.now(), count: 1 });
    const b = req.body ?? {};
    const kind = ['js', 'native', 'render'].includes(b.kind) ? b.kind : 'js';
    await q(
      `insert into client_errors (kind, message, stack, platform, device_name, os_version, app_version, ip) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [kind, clip(b.message, 1000) ?? 'unknown', clip(b.stack, 12000), clip(b.platform, 20), clip(b.device_name, 120), clip(b.os_version, 40), clip(b.app_version, 20), ip],
    );
    res.status(204).end();
  }),
);

/** Tiny "has anything changed?" check that apps call every ~2 s (see pulse.js). */
api.get('/pulse', (req, res) => {
  const t = peekToken(req);
  const shopId = typeof req.query.shop === 'string' && /^[0-9a-f-]{36}$/.test(req.query.shop) ? req.query.shop : undefined;
  res.set('Cache-Control', 'no-store');
  res.json(pulse({ shopId, customerId: t?.role === 'customer' ? t.sub : undefined }));
});

// ------------------------------------------------------------------ public (customer app)

const PUBLIC_SHOP = 's.id, s.name, s.category, s.address, s.mobile, s.latitude, s.longitude, s.is_open, s.photo_path, s.owner_name, s.owner_photo_path, s.updated_at, s.delivery_enabled, s.delivery_per_km, s.delivery_min_fee, s.delivery_max_km, s.category_request, case when s.hours_auto then s.hours end as hours, s.hours_auto, s.express, s.cash_fee, (s.upi_id_enc is not null or (s.bank_account_enc is not null and s.bank_ifsc is not null)) as accepts_upi';
/** On the shelf (shown on the shop page, maybe as "Out of stock"). */
const LISTABLE = 'p.in_stock and (p.expiry is null or p.expiry >= current_date)';
/** Can be bought now: listed and, if the shop counts its stock, some left. */
const VISIBLE = `${LISTABLE} and (p.stock_qty is null or p.stock_qty > 0)`;
/** Shops whose owner an admin has blocked are hidden from customers. */
const LISTED = 'not exists (select 1 from owners ow where ow.id = s.owner_id and ow.is_blocked)';
const SHOP_RATING = `(select round(avg(r.stars)::numeric, 1)::float from ratings r where r.shop_id = s.id and r.direction = 'customer_to_shop') as rating_avg,
                     (select count(*)::int from ratings r where r.shop_id = s.id and r.direction = 'customer_to_shop') as rating_count`;
const likeEscape = (v) => v.replace(/[\\%_]/g, (c) => '\\' + c);

api.get(
  '/catalog',
  ah(async (req, res) => {
    const { rows } = await q('select * from catalog_items order by key');
    res.set('Cache-Control', 'public, max-age=3600');
    res.json(rows.map((c) => catalogOut(req, c)));
  }),
);

/**
 * Shops within `radius` metres, nearest first (also when searching). With `q`, a shop matches by its
 * name, by category (`cats`, resolved by the app from names in any language) or by any
 * product whose names/aliases in any language contain the query.
 */
api.get(
  '/shops/nearby',
  ah(async (req, res) => {
    const { lat, lng, radius, q: query, cats } = nearbySchema.parse(req.query);
    const dLat = radius / 111_320;
    const dLng = radius / (111_320 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
    const like = query ? `%${likeEscape(query)}%` : null;
    const { rows } = await q(
      `with near as (
         select ${PUBLIC_SHOP}, ${SHOP_RATING},
                6371000 * 2 * asin(sqrt(
                  power(sin(radians(s.latitude - $1) / 2), 2) +
                  cos(radians($1)) * cos(radians(s.latitude)) * power(sin(radians(s.longitude - $2) / 2), 2)
                )) as distance_m
           from shops s
          where s.latitude between $1 - $4 and $1 + $4
            and s.longitude between $2 - $5 and $2 + $5
            and ${LISTED}
       ), scored as (
         select n.*,
                ($6::text is not null and lower(n.name) like $6) as name_match,
                (n.category::text = any($7::text[])) as cat_match,
                (select count(*)::int from products p where p.shop_id = n.id and ${VISIBLE}) as product_count,
                (select count(*)::int from products p
                  where p.shop_id = n.id and ${VISIBLE} and p.offer is not null
                    and (p.offer->>'ends' is null or p.offer->>'ends' >= to_char(current_date, 'YYYY-MM-DD'))) as offer_count,
                coalesce((
                  select json_agg(o) from (
                    select p.id, p.names, p.primary_lang, p.catalog_key, p.price, p.unit_qty, p.unit, p.image_path, p.offer, p.ready_in_min
                      from products p
                     where p.shop_id = n.id and ${VISIBLE} and p.offer is not null
                       and (p.offer->>'ends' is null or p.offer->>'ends' >= to_char(current_date, 'YYYY-MM-DD'))
                     order by p.updated_at desc nulls last
                     limit 4
                  ) o), '[]'::json) as offer_items,
                case when $6::text is null then '[]'::json else coalesce((
                  select json_agg(m) from (
                    select p.id, p.names, p.primary_lang, p.catalog_key, p.price, p.unit_qty, p.unit, p.image_path, p.offer, p.ready_in_min
                      from products p
                     where p.shop_id = n.id and ${VISIBLE} and p.search_text like $6
                     order by p.price asc
                     limit 6
                  ) m), '[]'::json) end as matches
           from near n
          where n.distance_m <= $3
       )
       select * from scored
        where $6::text is null or name_match or cat_match or json_array_length(matches) > 0
        order by distance_m asc
        limit 100`,
      [lat, lng, radius, dLat, dLng, like, cats],
    );
    res.json(
      rows.map(({ matches, offer_items, ...s }) => ({
        ...shopOut(req, s),
        matches: matches.map((p) => productLite(req, p)),
        offer_items: offer_items.map((p) => productLite(req, p)),
      })),
    );
  }),
);

api.get(
  '/shops/:id',
  ah(async (req, res) => {
    const { rows } = await q(
      `select ${PUBLIC_SHOP}, ${SHOP_RATING},
              (select count(*)::int from products p where p.shop_id = s.id and ${VISIBLE}) as product_count
         from shops s where s.id = $1 and ${LISTED}`,
      [req.params.id],
    );
    if (!rows[0]) throw new HttpError(404, 'not_found');
    res.json(shopOut(req, rows[0]));
  }),
);

api.get(
  '/shops/:id/products',
  ah(async (req, res) => {
    const { rows } = await q(
      `select * from products p where p.shop_id = $1 and ${LISTABLE}
        order by (p.stock_qty is not null and p.stock_qty <= 0), p.created_at desc`,
      [req.params.id],
    );
    res.json(rows.map((p) => productOut(req, p)));
  }),
);

/** Latest written reviews of a shop. */
api.get(
  '/shops/:id/reviews',
  ah(async (req, res) => {
    const { rows } = await q(
      `select r.stars, r.comment, r.created_at, c.name as customer_name
         from ratings r join customers c on c.id = r.customer_id
        where r.shop_id = $1 and r.direction = 'customer_to_shop'
        order by r.created_at desc limit 20`,
      [req.params.id],
    );
    res.json(rows.map((r) => ({ ...r, customer_name: r.customer_name.split(' ')[0] })));
  }),
);

// ------------------------------------------------------------------ customers

const CUSTOMER_OUT = 'id, name, mobile, email, photo_path, pin_hash is not null as has_pin';

api.post(
  '/customer/register',
  ah(async (req, res) => {
    const { name, mobile, email, password, pin, device } = customerRegisterSchema.parse(req.body);
    const hash = await passwordHash(password);
    const pinHash = pin ? await hashPin(pin) : null;
    let customer;
    try {
      customer = (
        await q(`insert into customers (name, mobile, email, password_hash, pin_hash) values ($1, $2, $3, $4, $5) returning ${CUSTOMER_OUT}`, [
          name,
          mobile,
          email,
          hash,
          pinHash,
        ])
      ).rows[0];
    } catch (e) {
      if (e.code === '23505') throw new HttpError(409, 'mobile_taken');
      throw e;
    }
    const token = await startSession(req, 'customer', customer.id, device);
    res.status(201).json({ token, customer: customerOut(req, customer) });
  }),
);

api.post(
  '/customer/login',
  ah(async (req, res) => {
    const { mobile, email, password, pin, device } = customerLoginSchema.parse(req.body);
    const key = `${req.ip}|c|${mobile ?? email}`;
    if (tooManyAttempts(key)) throw new HttpError(429, 'too_many_attempts');
    // Either the mobile number or the email signs in (no password needed).
    const { rows } = await q(
      `select ${CUSTOMER_OUT}, password_hash, is_blocked, pin_hash, pin_fails, pin_locked_until from customers
        where password_hash is not null
          and (($1::text is not null and mobile = $1) or ($1::text is null and lower(email) = $2))
        limit 2`,
      [mobile ?? null, email ?? null],
    );
    // One email used on several accounts can't tell them apart: ask for the mobile number instead.
    if (!password && rows.length > 1) throw new HttpError(409, 'ambiguous_login');
    const c = rows[0];
    const ok = c && (password ? await bcrypt.compare(password, c.password_hash) : true);
    if (!ok) {
      recordFailure(key);
      throw new HttpError(401, 'invalid_credentials');
    }
    if (c.is_blocked) throw new HttpError(403, 'account_blocked');
    if (!password) await checkPin('customer', c, pin);
    failures.delete(key);
    const token = await startSession(req, 'customer', c.id, device);
    res.json({ token, customer: customerOut(req, c) });
  }),
);

api.get('/customer/me', requireCustomer, (req, res) => res.json({ customer: customerOut(req, req.customer) }));

/** Customer makes (first time) or changes the 4-digit login PIN. */
api.post(
  '/customer/pin',
  requireCustomer,
  ah(async (req, res) => {
    await changePin('customer', req.customer.id, pinChangeSchema.parse(req.body));
    res.json({ ok: true });
  }),
);

/** Turns the login PIN off (needs the current PIN). */
api.post(
  '/customer/pin/remove',
  requireCustomer,
  ah(async (req, res) => {
    const { current_pin } = pinChangeSchema.pick({ current_pin: true }).parse(req.body);
    await removePin('customer', req.customer.id, current_pin);
    res.json({ ok: true });
  }),
);

/** Confirms the PIN (e.g. before turning on fingerprint sign-in). Wrong tries count as at sign-in. */
api.post(
  '/customer/pin/check',
  requireCustomer,
  ah(async (req, res) => {
    const { pin: p } = pinChangeSchema.pick({ pin: true }).parse(req.body);
    const row = (await q('select id, pin_hash, pin_fails, pin_locked_until from customers where id = $1', [req.customer.id])).rows[0];
    if (!row.pin_hash) throw new HttpError(409, 'no_pin');
    await checkPin('customer', row, p);
    res.json({ ok: true });
  }),
);

/** Customer uploads a profile photo; then PATCH /customer/me/photo to use it. */
api.post(
  '/customer/uploads',
  requireCustomer,
  upload.single('file'),
  ah(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'no_file');
    const p = await saveCustomerImage(req.customer.id, req.file);
    res.status(201).json({ path: p, url: publicUrl(req, p) });
  }),
);

api.patch(
  '/customer/me/photo',
  requireCustomer,
  ah(async (req, res) => {
    const { photo_path } = customerPhotoSchema.parse(req.body);
    if (photo_path && !(await customerOwnsUpload(req.customer.id, photo_path))) throw new HttpError(400, 'invalid_image');
    const old = req.customer.photo_path;
    const { rows } = await q(`update customers set photo_path = $2 where id = $1 returning ${CUSTOMER_OUT}`, [req.customer.id, photo_path]);
    if (old && old !== photo_path) await deleteUpload(old);
    res.json({ customer: customerOut(req, rows[0]) });
  }),
);

api.patch(
  '/customer/me',
  requireCustomer,
  ah(async (req, res) => {
    const { name, email } = customerPatchSchema.parse(req.body);
    const { rows } = await q(`update customers set name = $2, email = $3 where id = $1 returning ${CUSTOMER_OUT}`, [req.customer.id, name, email]);
    res.json({ customer: customerOut(req, rows[0]) });
  }),
);

// ------------------------------------------------------------------ orders

const factor = (unit) => (unit === 'kg' || unit === 'l' ? 1000 : 1);
const round2 = (n) => Math.round(n * 100) / 100;

const orderOut = (req, o) => ({
  ...o,
  total: Number(o.total),
  items_total: num(o.items_total ?? o.total),
  delivery_fee: num(o.delivery_fee ?? 0),
  delivery_km: num(o.delivery_km),
  items: o.items.map((it) => ({ ...it, image_url: publicUrl(req, it.image_path) })),
});

/** Customer places a pickup order. Prices come from the database, never from the app. */
api.post(
  '/customer/orders',
  requireCustomer,
  ah(async (req, res) => {
    const body = orderCreateSchema.parse(req.body);
    const order = await tx(async (c) => {
      const shop = (await c.query(`select s.* from shops s where s.id = $1 and ${LISTED}`, [body.shop_id])).rows[0];
      if (!shop) throw new HttpError(404, 'shop_not_found');
      if (!shop.is_open) throw new HttpError(409, 'shop_closed');

      const ids = [...new Set(body.items.map((i) => i.product_id))];
      const { rows: products } = await c.query(
        `select p.* from products p where p.shop_id = $1 and p.id = any($2::uuid[]) and ${VISIBLE}`,
        [shop.id, ids],
      );
      const byId = new Map(products.map((p) => [p.id, p]));
      const items = [];
      for (const it of body.items) {
        const p = byId.get(it.product_id);
        if (!p) throw new HttpError(409, 'item_unavailable');
        if (p.stock_qty !== null && Number(p.stock_qty) < it.base_qty) {
          const e = new HttpError(409, 'out_of_stock');
          e.extra = { product_id: p.id, left: Math.max(0, Number(p.stock_qty)) };
          throw e;
        }
        const packs = it.base_qty / (Number(p.unit_qty) * factor(p.unit));
        const offer = offerActive(p.offer) ? p.offer : null;
        const priced = priceWithOffer(Number(p.price), packs, offer, { unit: p.unit, unit_qty: p.unit_qty });
        items.push({
          product_id: p.id,
          names: p.names,
          primary_lang: p.primary_lang,
          catalog_key: p.catalog_key,
          image_path: p.image_path,
          unit: p.unit,
          price: Number(p.price),
          unit_qty: Number(p.unit_qty),
          base_qty: it.base_qty,
          line_total: round2(priced.total),
          saved: round2(priced.saved),
          offer,
        });
      }
      const itemsTotal = round2(items.reduce((sum, i) => sum + i.line_total, 0));

      // Home delivery: the shop must offer it, the address must be within its range, and it is paid online.
      let fee = 0;
      let km = null;
      const d = body.fulfilment === 'delivery' ? body.delivery : null;
      if (body.fulfilment === 'delivery') {
        if (!shop.delivery_enabled) throw new HttpError(409, 'no_delivery');
        if (!d) throw new HttpError(400, 'address_required');
        const m = distanceM(shop, d);
        if (m / 1000 > Number(shop.delivery_max_km)) throw new HttpError(409, 'too_far_for_delivery');
        ({ fee, km } = deliveryFee(shop, m));
      }

      // Ready time: the slowest item's "ready in" (e.g. tailoring 2 days), or the urgent option picked.
      const readyIn = Math.max(0, ...products.map((p) => Number(p.ready_in_min) || 0));
      let express = null;
      if (body.express_minutes) {
        express = (shop.express ?? []).find((o) => o.minutes === body.express_minutes) ?? null;
        if (!express) throw new HttpError(409, 'express_unavailable');
      }
      const expressCharge = round2(expressFee(express, itemsTotal));
      // Home delivery and urgent orders are paid online first; a normal pickup can be paid at the shop.
      const payment = body.fulfilment === 'delivery' || express ? 'online' : body.payment;
      const now = Date.now();
      const readyBy = express ? new Date(now + express.minutes * 60_000) : readyIn ? new Date(now + readyIn * 60_000) : null;
      let pickupAt = null;
      if (body.fulfilment === 'pickup' && body.pickup_at) {
        pickupAt = new Date(body.pickup_at);
        if (pickupAt.getTime() < now - 5 * 60_000 || pickupAt.getTime() > now + 60 * 86_400_000) throw new HttpError(400, 'bad_pickup_time');
        if (readyBy && pickupAt.getTime() < readyBy.getTime() - 5 * 60_000) throw new HttpError(409, 'pickup_before_ready');
      }
      // Pay at the shop: the owner may add a small charge (fixed or % of the items).
      const cashCharge = payment === 'cash' ? round2(expressFee(shop.cash_fee, itemsTotal)) : 0;
      const total = round2(itemsTotal + fee + expressCharge + cashCharge);
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const { rows } = await c.query(
        `insert into orders (code, shop_id, customer_id, customer_name, customer_mobile, items, total, note,
                             fulfilment, items_total, delivery_fee, delivery_km, delivery_address, delivery_latitude, delivery_longitude,
                             payment_method, customer_sharing, pickup_at, ready_by, express, express_fee, cash_fee)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22) returning *`,
        [code, shop.id, req.customer.id, req.customer.name, req.customer.mobile, JSON.stringify(items), total, body.note,
         body.fulfilment, itemsTotal, fee, km, d?.address ?? null, d?.latitude ?? null, d?.longitude ?? null,
         payment, body.fulfilment === 'pickup' && body.share_location, pickupAt, readyBy, express ? JSON.stringify(express) : null, expressCharge, cashCharge],
      );
      // Take the items off the shelf and note what they cost the shop (for profit).
      await takeStock(c, shop.id, rows[0].id, items);
      const saved = await c.query('update orders set items = $2 where id = $1 returning *', [rows[0].id, JSON.stringify(items)]);
      return { ...saved.rows[0], shop_name: shop.name };
    });
    bumpOrders(order.shop_id, order.customer_id);
    res.status(201).json(orderOut(req, order));
  }),
);

/** Full order history: what was bought, when each step happened, and the rating given. */
api.get(
  '/customer/orders',
  requireCustomer,
  ah(async (req, res) => {
    const { rows } = await q(
      `select o.*, s.name as shop_name, s.latitude as shop_latitude, s.longitude as shop_longitude, s.mobile as shop_mobile,
              s.photo_path as shop_photo_path, s.category as shop_category,
              (select json_build_object('stars', r.stars, 'comment', r.comment) from ratings r
                where r.order_id = o.id and r.direction = 'customer_to_shop') as my_rating
         from orders o join shops s on s.id = o.shop_id
        where o.customer_id = $1 order by o.created_at desc limit 200`,
      [req.customer.id],
    );
    res.json(rows.map((o) => ({ ...orderOut(req, o), shop_photo_url: publicUrl(req, o.shop_photo_path) })));
  }),
);

api.post(
  '/customer/orders/:id/cancel',
  requireCustomer,
  ah(async (req, res) => {
    const rows = await tx(async (c) => {
      const r = await c.query(
        `update orders set status = 'cancelled', closed_at = now() where id = $1 and customer_id = $2 and status = 'pending' returning *`,
        [req.params.id, req.customer.id],
      );
      if (r.rows[0]) await returnStock(c, r.rows[0].id);
      return r.rows;
    });
    if (!rows[0]) throw new HttpError(409, 'cannot_cancel');
    bumpProducts();
    bumpOrders(rows[0].shop_id, rows[0].customer_id);
    res.json(orderOut(req, rows[0]));
  }),
);

/** Customer rates the shop after picking up. */
api.post(
  '/customer/orders/:id/rating',
  requireCustomer,
  ah(async (req, res) => {
    const { stars, comment } = ratingSchema.parse(req.body);
    const o = (await q('select id, shop_id, status from orders where id = $1 and customer_id = $2', [req.params.id, req.customer.id])).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    if (o.status !== 'completed') throw new HttpError(409, 'not_completed');
    await q(
      `insert into ratings (order_id, direction, shop_id, customer_id, stars, comment) values ($1, 'customer_to_shop', $2, $3, $4, $5)
       on conflict (order_id, direction) do update set stars = excluded.stars, comment = excluded.comment, created_at = now()`,
      [o.id, o.shop_id, req.customer.id, stars, comment],
    );
    res.status(201).json({ stars, comment });
  }),
);

// Owner side: allowed status moves and the time column each one stamps.
const NEXT = { pending: ['accepted', 'rejected'], accepted: ['ready', 'rejected'], ready: ['completed'] };
const STAMP = { accepted: 'accepted_at', ready: 'ready_at', completed: 'completed_at', rejected: 'closed_at' };

api.get(
  '/me/orders',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const { rows } = await q(
      `select o.*,
              (select round(avg(r.stars)::numeric, 1)::float from ratings r where r.customer_id = o.customer_id and r.direction = 'shop_to_customer') as customer_rating_avg,
              (select count(*)::int from ratings r where r.customer_id = o.customer_id and r.direction = 'shop_to_customer') as customer_rating_count,
              (select json_build_object('stars', r.stars, 'comment', r.comment) from ratings r
                where r.order_id = o.id and r.direction = 'shop_to_customer') as my_rating,
              (select json_build_object('stars', r.stars, 'comment', r.comment) from ratings r
                where r.order_id = o.id and r.direction = 'customer_to_shop') as their_rating,
              (select c.photo_path from customers c where c.id = o.customer_id) as customer_photo_path
         from orders o
        where o.shop_id = $1 and not (o.payment_method <> 'cash' and o.payment_status = 'unpaid')
        order by o.created_at desc limit 300`,
      [shop.id],
    );
    res.json(rows.map((o) => ({ ...orderOut(req, o), customer_photo_url: publicUrl(req, o.customer_photo_path) })));
  }),
);

api.patch(
  '/me/orders/:id',
  requireOwner,
  ah(async (req, res) => {
    const { status } = orderStatusSchema.parse(req.body);
    const shop = await myShop(req.owner.id);
    const cur = (await q('select status, payment_method, payment_status from orders where id = $1 and shop_id = $2', [req.params.id, shop.id])).rows[0];
    if (!cur) throw new HttpError(404, 'not_found');
    if (cur.payment_method !== 'cash' && cur.payment_status === 'unpaid') throw new HttpError(409, 'not_paid');
    if (!NEXT[cur.status]?.includes(status)) throw new HttpError(409, 'invalid_transition');
    const rows = await tx(async (c) => {
      const r = await c.query(`update orders set status = $2, ${STAMP[status]} = now() where id = $1 returning *`, [req.params.id, status]);
      if (status === 'rejected') await returnStock(c, req.params.id);
      return r.rows;
    });
    if (status === 'rejected') bumpProducts();
    bumpOrders(rows[0].shop_id, rows[0].customer_id);
    res.json(orderOut(req, rows[0]));
  }),
);

// ------------------------------------------------------------------ online payment

/**
 * Customer finished paying online. card = the built-in TEST card page (no real money);
 * upi = paid from PhonePe / Google Pay / any UPI app straight to the shop's UPI ID — the app can't
 * see the bank, so it is "claimed" until the shop checks its bank app and taps "Payment received".
 */
api.post(
  '/customer/orders/:id/pay',
  requireCustomer,
  ah(async (req, res) => {
    const { method, ref } = orderPaySchema.parse(req.body);
    const o = (await q('select * from orders where id = $1 and customer_id = $2', [req.params.id, req.customer.id])).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    if (o.payment_status !== 'unpaid') return res.json(orderOut(req, o));
    if (o.status !== 'pending') throw new HttpError(409, 'cannot_pay');
    const status = method === 'card' ? 'paid' : 'claimed';
    const payRef = ref || (method === 'card' ? `TEST-${randomBytes(4).toString('hex').toUpperCase()}` : null);
    const { rows } = await q(
      `update orders set payment_method = $2, payment_status = $3, payment_ref = $4, paid_at = now() where id = $1 returning *`,
      [o.id, method, status, payRef],
    );
    bumpOrders(o.shop_id, o.customer_id);
    res.json(orderOut(req, rows[0]));
  }),
);

/** Shop confirms the money reached its account (UPI) or was paid in cash at the counter. */
api.post(
  '/me/orders/:id/payment-received',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const { rows } = await q(
      `update orders set payment_status = 'paid', paid_at = coalesce(paid_at, now()) where id = $1 and shop_id = $2 returning *`,
      [req.params.id, shop.id],
    );
    if (!rows[0]) throw new HttpError(404, 'not_found');
    bumpOrders(rows[0].shop_id, rows[0].customer_id);
    res.json(orderOut(req, rows[0]));
  }),
);

/**
 * Where the customer pays for one order: the shop's UPI ID, or its bank account as a UPI
 * address (account@IFSC.ifsc.npci). Decrypted only here, only for this order's customer,
 * only while the order is waiting for payment.
 */
api.get(
  '/customer/orders/:id/pay-info',
  requireCustomer,
  ah(async (req, res) => {
    const own = (await q('select shop_id from orders where id = $1 and customer_id = $2', [req.params.id, req.customer.id])).rows[0];
    if (own) await settlePayout(own.shop_id);
    const o = (
      await q(
        `select o.id, o.code, o.total, o.status, o.payment_status, s.name as shop_name, s.upi_name, s.owner_name,
                s.payout_method, s.upi_id_enc, s.bank_account_enc, s.bank_ifsc, s.bank_holder
           from orders o join shops s on s.id = o.shop_id where o.id = $1 and o.customer_id = $2`,
        [req.params.id, req.customer.id],
      )
    ).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    if (o.payment_status !== 'unpaid' || o.status !== 'pending') return res.json({ available: false });
    const upi = decrypt(o.upi_id_enc);
    const acct = decrypt(o.bank_account_enc);
    const useBank = !!(acct && o.bank_ifsc && (o.payout_method === 'bank' || !upi));
    if (!upi && !useBank) return res.json({ available: false });
    res.json({
      available: true,
      kind: useBank ? 'bank' : 'upi',
      pa: useBank ? `${acct}@${o.bank_ifsc}.ifsc.npci` : upi,
      pn: (useBank ? o.bank_holder : o.upi_name) || o.owner_name || o.shop_name,
      amount: Number(o.total),
      note: `Order ${o.code}`,
      // What the customer sees on screen (bank number partly hidden).
      label: useBank ? `A/c ${maskAccount(acct)} · ${o.bank_ifsc}` : upi,
    });
  }),
);

// ------------------------------------------------------------------ live tracking

const LIVE_STATUSES = ['pending', 'accepted', 'ready'];
const FRESH = "now() - interval '10 minutes'";

async function saveSpot(orderId, who, body) {
  const { latitude, longitude, accuracy } = locationSchema.parse(body);
  await q(
    `insert into order_tracking (order_id, who, latitude, longitude, accuracy) values ($1, $2, $3, $4, $5)
     on conflict (order_id, who) do update set latitude = excluded.latitude, longitude = excluded.longitude,
       accuracy = excluded.accuracy, updated_at = now()`,
    [orderId, who, latitude, longitude, accuracy ?? null],
  );
}

/** Everything the live map needs for one order. */
async function trackInfo(o) {
  const shop = (await q('select name, latitude, longitude, mobile from shops where id = $1', [o.shop_id])).rows[0];
  const spots = (await q(`select who, latitude, longitude, accuracy, updated_at from order_tracking where order_id = $1 and updated_at > ${FRESH}`, [o.id])).rows;
  const live = LIVE_STATUSES.includes(o.status);
  const at = (who) => (live ? (spots.find((x) => x.who === who) ?? null) : null);
  return {
    order_id: o.id,
    status: o.status,
    fulfilment: o.fulfilment,
    customer_sharing: o.customer_sharing,
    shop: { name: shop.name, latitude: shop.latitude, longitude: shop.longitude, mobile: shop.mobile },
    destination: o.fulfilment === 'delivery' ? { address: o.delivery_address, latitude: o.delivery_latitude, longitude: o.delivery_longitude } : null,
    customer: at('customer'),
    rider: at('shop'),
  };
}

/** Customer turns live location sharing on/off for a pickup order. */
api.post(
  '/customer/orders/:id/share',
  requireCustomer,
  ah(async (req, res) => {
    const { sharing } = shareSchema.parse(req.body);
    const { rows } = await q('update orders set customer_sharing = $3 where id = $1 and customer_id = $2 returning *', [req.params.id, req.customer.id, sharing]);
    if (!rows[0]) throw new HttpError(404, 'not_found');
    if (!sharing) await q(`delete from order_tracking where order_id = $1 and who = 'customer'`, [rows[0].id]);
    bumpOrders(rows[0].shop_id, rows[0].customer_id);
    res.json(orderOut(req, rows[0]));
  }),
);

api.post(
  '/customer/orders/:id/location',
  requireCustomer,
  ah(async (req, res) => {
    const o = (await q('select id, status, customer_sharing from orders where id = $1 and customer_id = $2', [req.params.id, req.customer.id])).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    if (!o.customer_sharing || !LIVE_STATUSES.includes(o.status)) throw new HttpError(409, 'not_sharing');
    await saveSpot(o.id, 'customer', req.body);
    res.status(204).end();
  }),
);

/** The shop's phone on the way to a delivery address. */
api.post(
  '/me/orders/:id/location',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const o = (await q('select id, status, fulfilment from orders where id = $1 and shop_id = $2', [req.params.id, shop.id])).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    if (o.fulfilment !== 'delivery' || !LIVE_STATUSES.includes(o.status)) throw new HttpError(409, 'not_sharing');
    await saveSpot(o.id, 'shop', req.body);
    res.status(204).end();
  }),
);

api.get(
  '/customer/orders/:id/track',
  requireCustomer,
  ah(async (req, res) => {
    const o = (await q('select * from orders where id = $1 and customer_id = $2', [req.params.id, req.customer.id])).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    res.json(await trackInfo(o));
  }),
);

api.get(
  '/me/orders/:id/track',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const o = (await q('select * from orders where id = $1 and shop_id = $2', [req.params.id, shop.id])).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    res.json(await trackInfo(o));
  }),
);

/** Shop rates the customer after pickup. */
api.post(
  '/me/orders/:id/rating',
  requireOwner,
  ah(async (req, res) => {
    const { stars, comment } = ratingSchema.parse(req.body);
    const shop = await myShop(req.owner.id);
    const o = (await q('select id, customer_id, status from orders where id = $1 and shop_id = $2', [req.params.id, shop.id])).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    if (o.status !== 'completed') throw new HttpError(409, 'not_completed');
    await q(
      `insert into ratings (order_id, direction, shop_id, customer_id, stars, comment) values ($1, 'shop_to_customer', $2, $3, $4, $5)
       on conflict (order_id, direction) do update set stars = excluded.stars, comment = excluded.comment, created_at = now()`,
      [o.id, shop.id, o.customer_id, stars, comment],
    );
    res.status(201).json({ stars, comment });
  }),
);

/** The shop's own rating summary for its dashboard. */
api.get(
  '/me/rating',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const { rows } = await q(
      `select coalesce(round(avg(stars)::numeric, 1)::float, 0) as avg, count(*)::int as count
         from ratings where shop_id = $1 and direction = 'customer_to_shop'`,
      [shop.id],
    );
    res.json(rows[0]);
  }),
);

// ------------------------------------------------------------------ stock & profit (owner)

const stockOut = (req, p) => ({
  ...productOut(req, p, true),
  stock_qty: num(p.stock_qty),
  avg_cost: num(p.avg_cost),
  low_stock_at: num(p.low_stock_at),
  price: Number(p.price),
  unit_qty: Number(p.unit_qty),
});

/** Every product with what is left, what it cost, and what was sold in the last 7 days. */
api.get(
  '/me/stock',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const { rows } = await q(
      `select p.*,
              coalesce((select -sum(m.qty) from stock_moves m where m.product_id = p.id and m.kind in ('sale', 'counter_sale', 'return')
                          and m.created_at > now() - interval '7 days'), 0) as sold_7d,
              (select max(m.created_at) from stock_moves m where m.product_id = p.id and m.kind = 'purchase') as last_purchase_at
         from products p where p.shop_id = $1
        order by (p.stock_qty is null), (p.stock_qty <= coalesce(p.low_stock_at, 0)) desc, p.created_at desc`,
      [shop.id],
    );
    res.json(rows.map((p) => ({ ...stockOut(req, p), sold_7d: num(p.sold_7d), last_purchase_at: p.last_purchase_at })));
  }),
);

api.get(
  '/me/stock/moves',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const product = typeof req.query.product_id === 'string' && /^[0-9a-f-]{36}$/.test(req.query.product_id) ? req.query.product_id : null;
    const { rows } = await q(
      `select m.*, o.code as order_code from stock_moves m left join orders o on o.id = m.order_id
        where m.shop_id = $1 and ($2::uuid is null or m.product_id = $2) order by m.created_at desc, m.id desc limit 200`,
      [shop.id, product],
    );
    res.json(rows.map((m) => ({ ...m, qty: num(m.qty), unit_cost: num(m.unit_cost), amount: num(m.amount), packs: num(m.packs), pack_size: num(m.pack_size) })));
  }),
);

api.post(
  '/me/stock/purchase',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    res.status(201).json(stockOut(req, await recordPurchase(shop.id, purchaseSchema.parse(req.body))));
  }),
);

api.post(
  '/me/stock/adjust',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    res.json(stockOut(req, await adjustStock(shop.id, adjustSchema.parse(req.body))));
  }),
);

api.post(
  '/me/stock/:id/stop',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    res.json(stockOut(req, await stopCounting(shop.id, req.params.id)));
  }),
);

api.patch(
  '/me/stock/:id',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const { low_stock_at } = lowStockSchema.parse(req.body);
    res.json(stockOut(req, await setLowStock(shop.id, req.params.id, low_stock_at)));
  }),
);

/** Sales, cost and profit for a day or a range (India time). */
api.get(
  '/me/reports/summary',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const r = reportRangeSchema.parse(req.query);
    const { from, to } = dayRange(r.from, r.to);
    res.json(await profitReport(shop.id, from, to));
  }),
);

/** A 10-minute download link for the sales report (PDF or Excel-ready CSV). */
api.post(
  '/me/reports/link',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const b = reportLinkSchema.parse(req.body);
    reportRangeSchema.parse({ from: b.from, to: b.to });
    const { from, to } = dayRange(b.from, b.to);
    const name = `sales-${from}${to !== from ? `-to-${to}` : ''}.${b.format}`;
    res.json({ url: docLink(req, { doc: 'report', shop: shop.id, from, to, format: b.format }, name) });
  }),
);

// ------------------------------------------------------------------ bills

const billUrl = (req, o) => docLink(req, { doc: 'bill', order: o.id }, `bill-${billNo(o)}.pdf`);

api.post(
  '/customer/orders/:id/bill-link',
  requireCustomer,
  ah(async (req, res) => {
    const o = (await q('select id, code, status, completed_at from orders where id = $1 and customer_id = $2', [req.params.id, req.customer.id])).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    if (o.status !== 'completed') throw new HttpError(409, 'not_completed');
    res.json({ url: billUrl(req, o) });
  }),
);

api.post(
  '/me/orders/:id/bill-link',
  requireOwner,
  ah(async (req, res) => {
    const shop = await myShop(req.owner.id);
    const o = (await q('select id, code, status, completed_at from orders where id = $1 and shop_id = $2', [req.params.id, shop.id])).rows[0];
    if (!o) throw new HttpError(404, 'not_found');
    if (o.status !== 'completed') throw new HttpError(409, 'not_completed');
    res.json({ url: billUrl(req, o) });
  }),
);
