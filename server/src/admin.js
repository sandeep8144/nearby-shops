import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { randomInt, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

import { deviceSchema, requireAdmin, startSession } from './auth.js';
import { q } from './db.js';
import { ah, HttpError } from './errors.js';
import { publicUrl } from './files.js';
import { resetPin } from './pin.js';
import { adminCategoryRoutes } from './shopExtras.js';

/**
 * Platform admin API. The first admin is created with `npm run admin:create`; full admins can
 * then invite teammates (full or view-only) from the Team page.
 */
export const admin = Router();

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(128), device: deviceSchema });
const blockSchema = z.object({ is_blocked: z.boolean() });
const listSchema = z.object({
  q: z.string().trim().toLowerCase().max(80).optional(),
  status: z.enum(['pending', 'accepted', 'ready', 'completed', 'rejected', 'cancelled']).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});
const like = (v) => (v ? `%${v.replace(/[\\%_]/g, (c) => '\\' + c)}%` : null);

const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(8).max(128);
const forgotSchema = z.object({ email });
const resetSchema = z.object({ email, code: z.string().regex(/^\d{6}$/), password, device: deviceSchema });
const registerSchema = z.object({ name: z.string().trim().min(1).max(80), email, password });

/**
 * Roles: owner = super admin (everything; the only one who gives access),
 * admin = full use of the console, viewer = teammate (looks, changes nothing),
 * pending = registered and waiting for a super admin to give access.
 */
const ROLES = ['owner', 'admin', 'viewer'];
const roleSchema = z.object({ role: z.enum(ROLES) });

const isSuper = (a) => a.role === 'owner';

/** Only a super admin manages the team (never themselves). */
async function teamTarget(req) {
  if (!isSuper(req.admin)) throw new HttpError(403, 'not_allowed');
  if (req.params.id === req.admin.id) throw new HttpError(400, 'not_self');
  const { rows } = await q('select id, role, last_login_at from admins where id = $1', [req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'not_found');
  return rows[0];
}

const ADMIN_OUT = 'id, email, name, role';
const RESET_MINUTES = 30;

const attempts = new Map();
function limited(key, max = 5) {
  const a = attempts.get(key);
  return !!a && a.count >= max && Date.now() - a.first < 15 * 60_000;
}
function fail(key) {
  const a = attempts.get(key);
  attempts.set(key, a && Date.now() - a.first < 15 * 60_000 ? { ...a, count: a.count + 1 } : { first: Date.now(), count: 1 });
}

const sixDigits = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
const sameCode = (a, b) => !!a && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Gives an admin a fresh one-time code to set a new password (forgot password). */
async function issueCode(id) {
  const code = sixDigits();
  const { rows } = await q(
    `update admins set setup_code = $2, setup_kind = 'reset', setup_expires_at = now() + $3::interval
      where id = $1 returning email, setup_expires_at`,
    [id, code, `${RESET_MINUTES} minutes`],
  );
  // No email service is configured: the code is shown to the super admin on the Team page and
  // written to the server log, so it can be passed on.
  console.log(`[admin] reset code for ${rows[0].email}: ${code} (valid until ${rows[0].setup_expires_at.toISOString()})`);
  return { code, expires_at: rows[0].setup_expires_at };
}

/** First-time registration: the account waits until a super admin gives it a role. */
admin.post(
  '/register',
  ah(async (req, res) => {
    const { name, email: mail, password: pw } = registerSchema.parse(req.body);
    const key = `${req.ip}|register`;
    if (limited(key, 10)) throw new HttpError(429, 'too_many_attempts');
    fail(key);
    const hash = await bcrypt.hash(pw, 12);
    try {
      await q(`insert into admins (email, name, password_hash, role) values ($1, $2, $3, 'pending')`, [mail, name, hash]);
    } catch (e) {
      if (e.code === '23505') throw new HttpError(409, 'email_taken');
      throw e;
    }
    console.log(`[admin] access request from ${name} <${mail}> — approve it on the Team page`);
    res.status(201).json({ ok: true, pending: true });
  }),
);

admin.post(
  '/login',
  ah(async (req, res) => {
    const { email: mail, password: pw, device } = loginSchema.parse(req.body);
    const key = `${req.ip}|${mail}`;
    if (limited(key)) throw new HttpError(429, 'too_many_attempts');
    const { rows } = await q(`select ${ADMIN_OUT}, password_hash from admins where email = $1`, [mail]);
    if (!rows[0] || !(await bcrypt.compare(pw, rows[0].password_hash))) {
      fail(key);
      throw new HttpError(401, 'invalid_credentials');
    }
    attempts.delete(key);
    if (rows[0].role === 'pending') throw new HttpError(403, 'pending_approval');
    await q('update admins set last_login_at = now() where id = $1', [rows[0].id]);
    const token = await startSession(req, 'admin', rows[0].id, device);
    const { password_hash: _h, ...out } = rows[0];
    res.json({ token, admin: out });
  }),
);

/** Forgot password: creates a reset code. Always answers OK so emails can't be probed. */
admin.post(
  '/forgot',
  ah(async (req, res) => {
    const { email: mail } = forgotSchema.parse(req.body);
    const key = `${req.ip}|forgot`;
    if (limited(key, 10)) throw new HttpError(429, 'too_many_attempts');
    fail(key);
    const { rows } = await q('select id from admins where email = $1', [mail]);
    if (rows[0]) await issueCode(rows[0].id);
    res.json({ ok: true, minutes: RESET_MINUTES });
  }),
);

/** Sets a new password with a reset code, signs out old devices and signs in. */
admin.post(
  '/reset',
  ah(async (req, res) => {
    const { email: mail, code, password: pw, device } = resetSchema.parse(req.body);
    const key = `${req.ip}|reset|${mail}`;
    if (limited(key)) throw new HttpError(429, 'too_many_attempts');
    const { rows } = await q(`select ${ADMIN_OUT}, setup_code, setup_expires_at from admins where email = $1`, [mail]);
    const a = rows[0];
    if (!a || !sameCode(a.setup_code, code) || !a.setup_expires_at || a.setup_expires_at < new Date()) {
      fail(key);
      throw new HttpError(401, 'invalid_code');
    }
    attempts.delete(key);
    const hash = await bcrypt.hash(pw, 12);
    await q(`update admins set password_hash = $2, setup_code = null, setup_kind = null, setup_expires_at = null where id = $1`, [a.id, hash]);
    await q(`update sessions set revoked_at = now() where role = 'admin' and user_id = $1 and revoked_at is null`, [a.id]);
    if (a.role === 'pending') throw new HttpError(403, 'pending_approval'); // password saved, still waiting for access
    await q('update admins set last_login_at = now() where id = $1', [a.id]);
    const token = await startSession(req, 'admin', a.id, device);
    res.json({ token, admin: { id: a.id, email: a.email, name: a.name, role: a.role } });
  }),
);

admin.use(requireAdmin);

// Waiting accounts can't use anything until a super admin gives them a role.
admin.use((req, _res, next) => (req.admin.role === 'pending' ? next(new HttpError(403, 'pending_approval')) : next()));

admin.get('/me', (req, res) => res.json({ admin: req.admin }));

// Teammates (view only) can look at everything but change nothing.
admin.use((req, _res, next) => (req.method === 'GET' || req.admin.role !== 'viewer' ? next() : next(new HttpError(403, 'read_only'))));

// ------------------------------------------------------------------ shop categories

adminCategoryRoutes(admin, ah);

// ------------------------------------------------------------------ team

/** Members and access requests. Super admin sees reset codes; admins see the list only. */
admin.get(
  '/team',
  ah(async (req, res) => {
    if (req.admin.role === 'viewer') throw new HttpError(403, 'not_allowed');
    const { rows } = await q(
      `select a.id, a.email, a.name, a.role, a.created_at, a.last_login_at, i.name as invited_by_name,
              a.setup_kind, a.setup_expires_at, a.setup_code,
              (select max(last_seen_at) from sessions s where s.role = 'admin' and s.user_id = a.id and s.revoked_at is null) as last_seen_at
         from admins a left join admins i on i.id = a.invited_by
        order by a.created_at`,
    );
    const now = new Date();
    const full = isSuper(req.admin);
    res.json(
      rows.map(({ setup_code, setup_kind, setup_expires_at, ...m }) => ({
        ...m,
        is_me: m.id === req.admin.id,
        pending: setup_code && setup_expires_at > now ? { kind: setup_kind, expires_at: setup_expires_at, code: full ? setup_code : null } : null,
      })),
    );
  }),
);

/** Super admin gives access (approves a request) or changes a role. */
admin.patch(
  '/team/:id',
  ah(async (req, res) => {
    const { role } = roleSchema.parse(req.body);
    await teamTarget(req);
    const { rows } = await q(`update admins set role = $2, invited_by = coalesce(invited_by, $3) where id = $1 returning ${ADMIN_OUT}`, [
      req.params.id,
      role,
      req.admin.id,
    ]);
    res.json(rows[0]);
  }),
);

admin.post(
  '/team/:id/code',
  ah(async (req, res) => {
    const t = await teamTarget(req);
    res.json(await issueCode(t.id));
  }),
);

/** Super admin removes a member or rejects a request. */
admin.delete(
  '/team/:id',
  ah(async (req, res) => {
    await teamTarget(req);
    await q('delete from admins where id = $1', [req.params.id]);
    await q(`update sessions set revoked_at = now() where role = 'admin' and user_id = $1 and revoked_at is null`, [req.params.id]);
    res.status(204).end();
  }),
);

admin.get(
  '/overview',
  ah(async (_req, res) => {
    const [counts, daily, recent, topShops] = await Promise.all([
      q(`select
           (select count(*)::int from shops) as shops,
           (select count(*)::int from shops where is_open) as open_shops,
           (select count(*)::int from customers where password_hash is not null) as customers,
           (select count(*)::int from products) as products,
           (select count(*)::int from orders) as orders,
           (select count(*)::int from orders where created_at >= current_date) as orders_today,
           (select count(*)::int from orders where status in ('pending', 'accepted', 'ready')) as orders_active,
           (select coalesce(sum(total), 0)::float from orders where status = 'completed') as revenue,
           (select coalesce(sum(total), 0)::float from orders where status = 'completed' and completed_at >= current_date) as revenue_today,
           (select round(avg(stars)::numeric, 2)::float from ratings where direction = 'customer_to_shop') as avg_shop_rating,
           (select count(*)::int from ratings) as ratings,
           (select count(*)::int from sessions where revoked_at is null and last_seen_at > now() - interval '1 day') as active_devices`),
      q(`select to_char(d, 'YYYY-MM-DD') as day,
                (select count(*)::int from orders o where o.created_at::date = d) as orders,
                (select coalesce(sum(total), 0)::float from orders o where o.completed_at::date = d) as revenue
           from generate_series(current_date - 13, current_date, interval '1 day') d order by d`),
      q(`select o.id, o.code, o.status, o.total::float, o.created_at, o.customer_name, s.name as shop_name
           from orders o join shops s on s.id = o.shop_id order by o.created_at desc limit 8`),
      q(`select s.id, s.name, s.category, count(o.id)::int as orders, coalesce(sum(o.total) filter (where o.status = 'completed'), 0)::float as revenue
           from shops s left join orders o on o.shop_id = s.id
          group by s.id order by orders desc limit 5`),
    ]);
    res.json({ counts: counts.rows[0], daily: daily.rows, recent: recent.rows, top_shops: topShops.rows });
  }),
);

admin.get(
  '/shops',
  ah(async (req, res) => {
    const { q: query, limit } = listSchema.parse(req.query);
    const { rows } = await q(
      `select s.*, ow.email as owner_email, ow.is_blocked, ow.created_at as owner_since,
              (select count(*)::int from products p where p.shop_id = s.id) as product_count,
              (select count(*)::int from orders o where o.shop_id = s.id) as order_count,
              (select coalesce(sum(total), 0)::float from orders o where o.shop_id = s.id and o.status = 'completed') as revenue,
              (select round(avg(stars)::numeric, 1)::float from ratings r where r.shop_id = s.id and r.direction = 'customer_to_shop') as rating_avg,
              (select count(*)::int from ratings r where r.shop_id = s.id and r.direction = 'customer_to_shop') as rating_count
         from shops s join owners ow on ow.id = s.owner_id
        where $1::text is null or lower(s.name) like $1 or lower(ow.email) like $1 or s.mobile like $1 or lower(s.address) like $1
        order by s.created_at desc limit $2`,
      [like(query), limit],
    );
    res.json(rows.map(({ upi_id_enc: _u, bank_account_enc: _b, upi_id: _p, payout_pin_hash: _h, payout_pending: _pp, ...s }) => ({ ...s, photo_url: publicUrl(req, s.photo_path) })));
  }),
);

admin.get(
  '/shops/:id',
  ah(async (req, res) => {
    const shop = (
      await q(
        `select s.*, ow.email as owner_email, ow.is_blocked, ow.pin_hash is not null as has_login_pin from shops s join owners ow on ow.id = s.owner_id where s.id = $1`,
        [req.params.id],
      )
    ).rows[0];
    if (!shop) throw new HttpError(404, 'not_found');
    const [products, orders, reviews, devices] = await Promise.all([
      q('select * from products where shop_id = $1 order by created_at desc', [shop.id]),
      q('select * from orders where shop_id = $1 order by created_at desc limit 50', [shop.id]),
      q(
        `select r.*, c.name as customer_name from ratings r join customers c on c.id = r.customer_id
          where r.shop_id = $1 order by r.created_at desc limit 50`,
        [shop.id],
      ),
      q(`select * from sessions where role = 'owner' and user_id = $1 order by last_seen_at desc limit 20`, [shop.owner_id]),
    ]);
    res.json({
      shop: { ...shop, upi_id_enc: undefined, bank_account_enc: undefined, upi_id: undefined, payout_pin_hash: undefined, payout_pending: undefined, payout_pin_set: !!shop.payout_pin_hash, payout_change_waiting: !!shop.payout_pending, photo_url: publicUrl(req, shop.photo_path) },
      products: products.rows.map(({ search_text: _s, ...p }) => ({ ...p, image_url: publicUrl(req, p.image_path) })),
      orders: orders.rows.map((o) => ({ ...o, total: Number(o.total) })),
      reviews: reviews.rows,
      devices: devices.rows,
    });
  }),
);

admin.get(
  '/customers',
  ah(async (req, res) => {
    const { q: query, limit } = listSchema.parse(req.query);
    const { rows } = await q(
      `select c.id, c.name, c.mobile, c.email, c.is_blocked, c.created_at, (c.password_hash is not null) as registered,
              (select count(*)::int from orders o where o.customer_id = c.id) as order_count,
              (select coalesce(sum(total), 0)::float from orders o where o.customer_id = c.id and o.status = 'completed') as spent,
              (select round(avg(stars)::numeric, 1)::float from ratings r where r.customer_id = c.id and r.direction = 'shop_to_customer') as rating_avg,
              (select max(last_seen_at) from sessions se where se.role = 'customer' and se.user_id = c.id) as last_seen_at
         from customers c
        where $1::text is null or lower(c.name) like $1 or c.mobile like $1 or lower(coalesce(c.email, '')) like $1
        order by c.created_at desc limit $2`,
      [like(query), limit],
    );
    res.json(rows);
  }),
);

admin.get(
  '/customers/:id',
  ah(async (req, res) => {
    const c = (await q('select id, name, mobile, email, is_blocked, created_at, pin_hash is not null as has_login_pin from customers where id = $1', [req.params.id])).rows[0];
    if (!c) throw new HttpError(404, 'not_found');
    const [orders, reviews, devices] = await Promise.all([
      q(
        `select o.*, s.name as shop_name from orders o join shops s on s.id = o.shop_id
          where o.customer_id = $1 order by o.created_at desc limit 100`,
        [c.id],
      ),
      q(
        `select r.*, s.name as shop_name from ratings r join shops s on s.id = r.shop_id
          where r.customer_id = $1 order by r.created_at desc limit 50`,
        [c.id],
      ),
      q(`select * from sessions where role = 'customer' and user_id = $1 order by last_seen_at desc limit 20`, [c.id]),
    ]);
    res.json({ customer: c, orders: orders.rows.map((o) => ({ ...o, total: Number(o.total) })), reviews: reviews.rows, devices: devices.rows });
  }),
);

admin.get(
  '/orders',
  ah(async (req, res) => {
    const { q: query, status, limit } = listSchema.parse(req.query);
    const { rows } = await q(
      `select o.*, s.name as shop_name from orders o join shops s on s.id = o.shop_id
        where ($1::order_status is null or o.status = $1)
          and ($2::text is null or o.code like $2 or lower(o.customer_name) like $2 or lower(s.name) like $2 or o.customer_mobile like $2)
        order by o.created_at desc limit $3`,
      [status ?? null, like(query), limit],
    );
    res.json(rows.map((o) => ({ ...o, total: Number(o.total) })));
  }),
);

admin.get(
  '/products',
  ah(async (req, res) => {
    const { q: query, limit } = listSchema.parse(req.query);
    const { rows } = await q(
      `select p.*, s.name as shop_name from products p join shops s on s.id = p.shop_id
        where $1::text is null or p.search_text like $1 or lower(s.name) like $1
        order by p.created_at desc limit $2`,
      [like(query), limit],
    );
    res.json(rows.map(({ search_text: _s, ...p }) => ({ ...p, image_url: publicUrl(req, p.image_path) })));
  }),
);

admin.get(
  '/ratings',
  ah(async (_req, res) => {
    const { rows } = await q(
      `select r.*, s.name as shop_name, c.name as customer_name
         from ratings r join shops s on s.id = r.shop_id join customers c on c.id = r.customer_id
        order by r.created_at desc limit 200`,
    );
    res.json(rows);
  }),
);

admin.get(
  '/errors',
  ah(async (_req, res) => {
    const { rows } = await q('select * from client_errors order by created_at desc limit 100');
    res.json(rows);
  }),
);

admin.get(
  '/devices',
  ah(async (_req, res) => {
    const { rows } = await q(
      `select se.*,
              case se.role
                when 'owner' then (select s.name || ' · ' || ow.email from owners ow left join shops s on s.owner_id = ow.id where ow.id = se.user_id)
                when 'customer' then (select c.name || ' · ' || c.mobile from customers c where c.id = se.user_id)
                else (select a.email from admins a where a.id = se.user_id)
              end as user_label
         from sessions se order by se.last_seen_at desc limit 300`,
    );
    res.json(rows);
  }),
);

/** Block / unblock an account. Blocking also signs it out on every device. */
async function setBlocked(table, role, id, isBlocked) {
  const { rowCount } = await q(`update ${table} set is_blocked = $2 where id = $1`, [id, isBlocked]);
  if (!rowCount) throw new HttpError(404, 'not_found');
  if (isBlocked) await q('update sessions set revoked_at = now() where role = $1 and user_id = $2 and revoked_at is null', [role, id]);
}

admin.patch(
  '/owners/:id',
  ah(async (req, res) => {
    const { is_blocked } = blockSchema.parse(req.body);
    await setBlocked('owners', 'owner', req.params.id, is_blocked);
    res.json({ ok: true });
  }),
);

admin.patch(
  '/customers/:id',
  ah(async (req, res) => {
    const { is_blocked } = blockSchema.parse(req.body);
    await setBlocked('customers', 'customer', req.params.id, is_blocked);
    res.json({ ok: true });
  }),
);

/** Owner forgot their payout PIN: clear it so they can create a new one on the next save. */
admin.post(
  '/shops/:id/reset-payout-pin',
  ah(async (req, res) => {
    const { rowCount } = await q('update shops set payout_pin_hash = null where id = $1', [req.params.id]);
    if (!rowCount) throw new HttpError(404, 'not_found');
    await q(`insert into payout_events (shop_id, kind, ip) values ($1, 'pin_reset', $2)`, [req.params.id, req.ip]);
    res.json({ ok: true });
  }),
);

/** Forgot the 4-digit login PIN: clear it; they make a new one at their next sign-in. */
admin.post(
  '/shops/:id/reset-login-pin',
  ah(async (req, res) => {
    const { rows } = await q('select owner_id from shops where id = $1', [req.params.id]);
    if (!rows[0] || !(await resetPin('owner', rows[0].owner_id))) throw new HttpError(404, 'not_found');
    res.json({ ok: true });
  }),
);

admin.post(
  '/customers/:id/reset-login-pin',
  ah(async (req, res) => {
    if (!(await resetPin('customer', req.params.id))) throw new HttpError(404, 'not_found');
    res.json({ ok: true });
  }),
);

admin.post(
  '/sessions/:id/revoke',
  ah(async (req, res) => {
    await q('update sessions set revoked_at = now() where id = $1 and revoked_at is null', [req.params.id]);
    res.json({ ok: true });
  }),
);
