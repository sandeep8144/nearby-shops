import bcrypt from 'bcryptjs';

import { q } from './db.js';
import { HttpError } from './errors.js';
import { decrypt, encrypt, maskAccount } from './vault.js';

/** How long a change to existing payout details waits before customers are sent there. */
export const HOLD_HOURS = 24;

/** Fields that decide where customers' money goes. */
export const PAYOUT_FIELDS = ['payout_method', 'upi_id', 'upi_name', 'bank_account', 'bank_ifsc', 'bank_holder'];

// Wrong-PIN protection: 5 tries per shop per 30 minutes.
const tries = new Map();
function checkTries(shopId) {
  const t = tries.get(shopId);
  if (t && t.count >= 5 && Date.now() - t.first < 30 * 60_000) throw new HttpError(429, 'too_many_attempts');
}
function failTry(shopId) {
  const t = tries.get(shopId);
  if (!t || Date.now() - t.first > 30 * 60_000) tries.set(shopId, { count: 1, first: Date.now() });
  else t.count++;
}

export const logPayout = (shopId, kind, ip) => q('insert into payout_events (shop_id, kind, ip) values ($1, $2, $3)', [shopId, kind, ip ?? null]);

/** Moves a pending change into use once its 24 hours are over. Returns true when it did. */
export async function settlePayout(shopId) {
  const { rows } = await q(
    `update shops set
        payout_method    = coalesce(payout_pending->>'payout_method', payout_method),
        upi_id_enc       = payout_pending->>'upi_id_enc',
        upi_name         = payout_pending->>'upi_name',
        bank_account_enc = payout_pending->>'bank_account_enc',
        bank_ifsc        = payout_pending->>'bank_ifsc',
        bank_holder      = payout_pending->>'bank_holder',
        payout_pending = null, payout_pending_at = null
      where id = $1 and payout_pending is not null and payout_pending_at <= now()
      returning id`,
    [shopId],
  );
  if (rows[0]) await logPayout(shopId, 'change_applied');
  return !!rows[0];
}

/**
 * Applies a payout change from the owner. Needs the payout PIN (or creates it the first time).
 * First-time details apply at once; changing existing details waits HOLD_HOURS.
 */
export async function changePayout(req, shop, patch) {
  const { payout_pin, new_payout_pin } = patch;
  checkTries(shop.id);
  if (shop.payout_pin_hash) {
    if (!payout_pin || !(await bcrypt.compare(payout_pin, shop.payout_pin_hash))) {
      failTry(shop.id);
      await logPayout(shop.id, 'wrong_pin', req.ip);
      throw new HttpError(403, 'wrong_pin');
    }
    tries.delete(shop.id);
  } else {
    if (!new_payout_pin) throw new HttpError(400, 'pin_required');
    await q('update shops set payout_pin_hash = $2 where id = $1', [shop.id, await bcrypt.hash(new_payout_pin, 11)]);
    await logPayout(shop.id, 'pin_set', req.ip);
  }

  // Start from what is in use (or already waiting) and apply the edits.
  const base = shop.payout_pending ?? {
    payout_method: shop.payout_method,
    upi_id_enc: shop.upi_id_enc,
    upi_name: shop.upi_name,
    bank_account_enc: shop.bank_account_enc,
    bank_ifsc: shop.bank_ifsc,
    bank_holder: shop.bank_holder,
  };
  const next = { ...base };
  if ('payout_method' in patch) next.payout_method = patch.payout_method;
  if ('upi_id' in patch) next.upi_id_enc = encrypt(patch.upi_id);
  if ('upi_name' in patch) next.upi_name = patch.upi_name;
  if ('bank_account' in patch) next.bank_account_enc = encrypt(patch.bank_account);
  if ('bank_ifsc' in patch) next.bank_ifsc = patch.bank_ifsc;
  if ('bank_holder' in patch) next.bank_holder = patch.bank_holder;

  // Same as what is in use → nothing to wait for.
  const same = (a, b) => (a ?? null) === (b ?? null);
  const plainSame =
    same(next.payout_method, shop.payout_method) &&
    same(decrypt(next.upi_id_enc), decrypt(shop.upi_id_enc)) &&
    same(next.upi_name, shop.upi_name) &&
    same(decrypt(next.bank_account_enc), decrypt(shop.bank_account_enc)) &&
    same(next.bank_ifsc, shop.bank_ifsc) &&
    same(next.bank_holder, shop.bank_holder);
  if (plainSame) {
    if (shop.payout_pending) await q('update shops set payout_pending = null, payout_pending_at = null where id = $1', [shop.id]);
    return;
  }

  const hadDetails = !!(shop.upi_id_enc || shop.bank_account_enc);
  if (!hadDetails) {
    await q(
      `update shops set payout_method = $2, upi_id_enc = $3, upi_name = $4, bank_account_enc = $5, bank_ifsc = $6, bank_holder = $7,
              payout_pending = null, payout_pending_at = null where id = $1`,
      [shop.id, next.payout_method, next.upi_id_enc, next.upi_name, next.bank_account_enc, next.bank_ifsc, next.bank_holder],
    );
    await logPayout(shop.id, 'set', req.ip);
    return;
  }
  await q(`update shops set payout_pending = $2, payout_pending_at = now() + interval '${HOLD_HOURS} hours' where id = $1`, [shop.id, JSON.stringify(next)]);
  await logPayout(shop.id, 'change_requested', req.ip);
}

/** What the owner sees about their payout: details in use, the waiting change, and recent events. */
export async function payoutView(s) {
  const p = s.payout_pending;
  const events = (await q('select kind, created_at from payout_events where shop_id = $1 order by created_at desc limit 8', [s.id])).rows;
  return {
    payout_pin_set: !!s.payout_pin_hash,
    payout_pending: p
      ? {
          payout_method: p.payout_method,
          upi_id: decrypt(p.upi_id_enc),
          bank_account_masked: maskAccount(decrypt(p.bank_account_enc)),
          bank_ifsc: p.bank_ifsc,
          effective_at: s.payout_pending_at,
        }
      : null,
    payout_events: events,
  };
}
