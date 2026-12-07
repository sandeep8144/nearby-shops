import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Encryption for the shop owner's payout details (UPI ID, bank account number).
 * AES-256-GCM: each value gets its own random IV and an authentication tag, so it can't be
 * read or silently changed by anyone who only has the database.
 *
 * Key: PAYOUT_SECRET from the server settings (32+ characters). When it is not set, the key is
 * derived from JWT_SECRET — so keep JWT_SECRET unchanged, or set PAYOUT_SECRET once and keep it.
 * Changing the key makes saved details unreadable (owners would just enter them again).
 */
const source = process.env.PAYOUT_SECRET || process.env.JWT_SECRET;
if (!source || source.length < 32) {
  console.error('PAYOUT_SECRET (or JWT_SECRET) is missing or too short');
  process.exit(1);
}
const KEY = Buffer.from(hkdfSync('sha256', source, 'nearby-shops', 'payout-details-v1', 32));
const PREFIX = 'v1:';

export function encrypt(plain) {
  if (plain === null || plain === undefined || plain === '') return null;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', KEY, iv);
  const data = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}

/** Returns null for empty values and for anything that can't be decrypted with this key. */
export function decrypt(stored) {
  if (!stored || !stored.startsWith(PREFIX)) return null;
  try {
    const raw = Buffer.from(stored.slice(PREFIX.length), 'base64');
    const d = createDecipheriv('aes-256-gcm', KEY, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export const maskAccount = (acct) => (acct ? `XXXX${acct.slice(-4)}` : null);
