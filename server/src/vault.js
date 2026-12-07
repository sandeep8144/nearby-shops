import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Encryption for the shop owner's payout details (UPI ID, bank account number).
 * AES-256-GCM: each value gets its own random IV and an authentication tag, so it can't be
 * read or silently changed by anyone who only has the database.
 *
 * Key: PAYOUT_SECRET from the server settings (32+ characters). It is optional: without it the
 * key is derived from JWT_SECRET. Values saved with the JWT_SECRET key can still be read after
 * PAYOUT_SECRET is added, and are re-encrypted with the new key on the next server start
 * (see migrate.js), after which JWT_SECRET no longer matters for them.
 */
const derive = (src) => Buffer.from(hkdfSync('sha256', src, 'nearby-shops', 'payout-details-v1', 32));
const jwtSecret = process.env.JWT_SECRET;
const payoutSecret = process.env.PAYOUT_SECRET && process.env.PAYOUT_SECRET.length >= 32 ? process.env.PAYOUT_SECRET : null;
if (process.env.PAYOUT_SECRET && !payoutSecret) console.warn('PAYOUT_SECRET is shorter than 32 characters; ignoring it');
const source = payoutSecret || jwtSecret;
if (!source || source.length < 32) {
  console.error('PAYOUT_SECRET (or JWT_SECRET) is missing or too short');
  process.exit(1);
}
const KEY = derive(source);
/** Older key (from JWT_SECRET) — only used to read values saved before PAYOUT_SECRET was set. */
const OLD_KEY = payoutSecret && jwtSecret && jwtSecret.length >= 32 ? derive(jwtSecret) : null;
const PREFIX = 'v1:';

export function encrypt(plain) {
  if (plain === null || plain === undefined || plain === '') return null;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', KEY, iv);
  const data = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}

function open(stored, key) {
  try {
    const raw = Buffer.from(stored.slice(PREFIX.length), 'base64');
    const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** Returns null for empty values and for anything that can't be decrypted. */
export function decrypt(stored) {
  if (!stored || !stored.startsWith(PREFIX)) return null;
  return open(stored, KEY) ?? (OLD_KEY ? open(stored, OLD_KEY) : null);
}

/** For the start-up migration: a value that only the old key can read, re-encrypted with the current key. */
export function reKey(stored) {
  if (!OLD_KEY || !stored || !stored.startsWith(PREFIX) || open(stored, KEY) !== null) return null;
  const plain = open(stored, OLD_KEY);
  return plain === null ? null : encrypt(plain);
}

export const maskAccount = (acct) => (acct ? `XXXX${acct.slice(-4)}` : null);
