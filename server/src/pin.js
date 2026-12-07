import bcrypt from 'bcryptjs';

import { q } from './db.js';
import { HttpError } from './errors.js';

/**
 * 4-digit login PIN for owners and customers. Wrong tries are counted in the database:
 * 5 wrong in a row locks the account's PIN for 15 minutes.
 */
const MAX_TRIES = 5;
const LOCK_MIN = 15;
const TABLES = { owner: 'owners', customer: 'customers' };

export const hashPin = (pin) => bcrypt.hash(pin, 10);

/**
 * Checks `pin` for an account row that has pin_hash / pin_fails / pin_locked_until.
 * Accounts without a PIN (it is optional) pass.
 */
export async function checkPin(role, row, pin) {
  if (!row.pin_hash) return;
  const table = TABLES[role];
  if (row.pin_locked_until && new Date(row.pin_locked_until) > new Date()) {
    const e = new HttpError(429, 'pin_locked');
    e.extra = { minutes: Math.ceil((new Date(row.pin_locked_until) - Date.now()) / 60_000) };
    throw e;
  }
  if (!pin) throw new HttpError(403, 'pin_required');
  if (await bcrypt.compare(pin, row.pin_hash)) {
    if (row.pin_fails) await q(`update ${table} set pin_fails = 0, pin_locked_until = null where id = $1`, [row.id]);
    return;
  }
  const { rows } = await q(
    `update ${table}
        set pin_fails = case when pin_fails + 1 >= $2 then 0 else pin_fails + 1 end,
            pin_locked_until = case when pin_fails + 1 >= $2 then now() + make_interval(mins => $3) else null end
      where id = $1 returning pin_fails, pin_locked_until`,
    [row.id, MAX_TRIES, LOCK_MIN],
  );
  if (rows[0].pin_locked_until) {
    const e = new HttpError(429, 'pin_locked');
    e.extra = { minutes: LOCK_MIN };
    throw e;
  }
  const e = new HttpError(403, 'wrong_pin');
  e.extra = { tries_left: MAX_TRIES - rows[0].pin_fails };
  throw e;
}

/** Sets or changes the PIN. Changing needs the current one. */
export async function changePin(role, id, { pin, current_pin }) {
  const table = TABLES[role];
  const row = (await q(`select id, pin_hash, pin_fails, pin_locked_until from ${table} where id = $1`, [id])).rows[0];
  if (row.pin_hash) {
    if (!current_pin) throw new HttpError(403, 'pin_required');
    await checkPin(role, row, current_pin);
  }
  await q(`update ${table} set pin_hash = $2, pin_fails = 0, pin_locked_until = null where id = $1`, [id, await hashPin(pin)]);
}

/** The person turns their login PIN off (it is optional). Needs the current PIN. */
export async function removePin(role, id, currentPin) {
  const table = TABLES[role];
  const row = (await q(`select id, pin_hash, pin_fails, pin_locked_until from ${table} where id = $1`, [id])).rows[0];
  if (!row.pin_hash) return;
  if (!currentPin) throw new HttpError(403, 'pin_required');
  await checkPin(role, row, currentPin);
  await q(`update ${table} set pin_hash = null, pin_fails = 0, pin_locked_until = null where id = $1`, [id]);
}

/** Admin: clears a forgotten PIN; the person makes a new one at their next sign-in. */
export async function resetPin(role, id) {
  const { rowCount } = await q(`update ${TABLES[role]} set pin_hash = null, pin_fails = 0, pin_locked_until = null where id = $1`, [id]);
  return rowCount > 0;
}
