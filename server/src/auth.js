import jwt from 'jsonwebtoken';
import { z } from 'zod';

import { q } from './db.js';
import { HttpError } from './errors.js';

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 32) {
  console.error('JWT_SECRET is missing or too short in server/.env');
  process.exit(1);
}

/** Device details the app sends at sign-in (all optional, all short). */
export const deviceSchema = z
  .object({
    device_id: z.string().max(80).optional(),
    device_name: z.string().max(120).optional(),
    platform: z.string().max(20).optional(),
    os_version: z.string().max(40).optional(),
    app_version: z.string().max(20).optional(),
  })
  .partial()
  .optional()
  .default({});

const clientIp = (req) => (req.ip ?? '').replace(/^::ffff:/, '');

/**
 * Records the signed-in device (model, platform, IP) and returns a 180-day token bound to it.
 * The app keeps the token, so the next launch opens straight into the right portal.
 */
export async function startSession(req, role, userId, device = {}) {
  const { rows } = await q(
    `insert into sessions (role, user_id, device_id, device_name, platform, os_version, app_version, ip, user_agent)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
    [
      role,
      userId,
      device.device_id ?? null,
      device.device_name ?? null,
      device.platform ?? null,
      device.os_version ?? null,
      device.app_version ?? null,
      clientIp(req),
      (req.get('user-agent') ?? '').slice(0, 300),
    ],
  );
  return jwt.sign({ sub: userId, role, sid: rows[0].id }, SECRET, { algorithm: 'HS256', expiresIn: '180d' });
}

function readToken(req) {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'unauthorized');
  try {
    return jwt.verify(token, SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'unauthorized');
  }
}

/** Checks the device session is still active and notes when/where it was last used. */
async function touchSession(req, payload) {
  if (!payload.sid) return; // tokens issued before device sessions existed
  const { rows } = await q(
    `update sessions
        set last_seen_at = case when last_seen_at < now() - interval '2 minutes' then now() else last_seen_at end,
            ip = $2
      where id = $1 and revoked_at is null
      returning id`,
    [payload.sid, clientIp(req)],
  );
  if (!rows[0]) throw new HttpError(401, 'unauthorized');
  req.sessionId = payload.sid;
}

function guard(role, load) {
  return async (req, _res, next) => {
    try {
      const payload = readToken(req);
      if ((payload.role ?? 'owner') !== role) throw new HttpError(403, 'forbidden');
      const user = await load(payload.sub);
      if (!user) throw new HttpError(401, 'unauthorized');
      if (user.is_blocked) throw new HttpError(403, 'account_blocked');
      await touchSession(req, payload);
      req[role] = user;
      next();
    } catch (e) {
      next(e);
    }
  };
}

export const requireOwner = guard('owner', async (id) => (await q('select id, email, is_blocked, pin_hash is not null as has_pin from owners where id = $1', [id])).rows[0]);
export const requireCustomer = guard(
  'customer',
  async (id) => (await q('select id, name, mobile, email, photo_path, is_blocked, pin_hash is not null as has_pin from customers where id = $1', [id])).rows[0],
);
export const requireAdmin = guard('admin', async (id) => (await q('select id, email, name, role from admins where id = $1', [id])).rows[0]);

/** Signs this device out (any role). */
export async function endSession(req) {
  try {
    const payload = readToken(req);
    if (payload.sid) await q('update sessions set revoked_at = now() where id = $1 and revoked_at is null', [payload.sid]);
  } catch {
    // already invalid — nothing to revoke
  }
}

/** Reads a token without touching the database (for the cheap /pulse check). */
export function peekToken(req) {
  try {
    return readToken(req);
  } catch {
    return null;
  }
}
