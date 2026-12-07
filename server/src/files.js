import { mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

import { q } from './db.js';
import { HttpError } from './errors.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Old local uploads (before photos moved into the database). Still served if present. */
export const UPLOADS_DIR = path.join(root, 'uploads');
/** Shared catalogue photos, committed to the repo. */
export const CATALOG_DIR = path.join(root, 'public', 'catalog');
mkdirSync(UPLOADS_DIR, { recursive: true });

const MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Photos are kept in memory, then stored in PostgreSQL (`images` table). That keeps them safe on
 * hosts whose disk is wiped on every deploy/restart (e.g. Render's free plan).
 */
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (MIME.has(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'unsupported_type'))),
});

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Saves an uploaded photo and returns its path, e.g. img/<uuid>.jpg */
export async function saveImage(ownerId, file, kind, credit = null) {
  const { rows } = await q('insert into images (owner_id, kind, mime, bytes, size, credit) values ($1, $2, $3, $4, $5, $6) returning id', [
    ownerId,
    kind,
    file.mimetype,
    file.buffer,
    file.size,
    credit,
  ]);
  return `img/${rows[0].id}.${EXT[file.mimetype]}`;
}

const IMG_RE = /^img\/([0-9a-f-]{36})\.(jpg|png|webp)$/;
export const imageIdFrom = (p) => (typeof p === 'string' ? (IMG_RE.exec(p)?.[1] ?? null) : null);

export const isCatalogPath = (p) => typeof p === 'string' && /^catalog\/[a-z0-9_-]+\.(jpg|png|webp)$/.test(p);

/** Saves a customer's profile photo and returns its path. */
export async function saveCustomerImage(customerId, file) {
  const { rows } = await q("insert into images (customer_id, kind, mime, bytes, size) values ($1, 'customer', $2, $3, $4) returning id", [
    customerId,
    file.mimetype,
    file.buffer,
    file.size,
  ]);
  return `img/${rows[0].id}.${EXT[file.mimetype]}`;
}

/** True when `p` is a photo this customer uploaded. */
export async function customerOwnsUpload(customerId, p) {
  const id = imageIdFrom(p);
  return !!id && (await q('select 1 from images where id = $1 and customer_id = $2', [id, customerId])).rowCount > 0;
}

/** True when `p` is a photo this owner uploaded (database or legacy disk upload). */
export async function ownsUpload(ownerId, p) {
  const id = imageIdFrom(p);
  if (id) return (await q('select 1 from images where id = $1 and owner_id = $2', [id, ownerId])).rowCount > 0;
  return typeof p === 'string' && p.startsWith(`uploads/${ownerId}/`) && !p.includes('..');
}

/** Deletes an owner's uploaded photo; catalogue photos are shared and never deleted. */
export async function deleteUpload(p) {
  const id = imageIdFrom(p);
  if (id) {
    await q('delete from images where id = $1', [id]).catch(() => {});
    return;
  }
  if (typeof p !== 'string' || !p.startsWith('uploads/') || p.includes('..')) return;
  await unlink(path.join(root, p)).catch(() => {});
}

export const publicUrl = (req, p) => (p ? `${req.protocol}://${req.get('host')}/${p}` : null);
