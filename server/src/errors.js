import { ZodError } from 'zod';
import multer from 'multer';

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

/** Wraps an async route so rejected promises reach the error handler. */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, ...(err.extra ?? {}) });
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'validation', details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  }
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'file_too_large' : 'bad_upload' });
  if (err?.code === '23505') return res.status(409).json({ error: 'conflict' }); // unique violation
  if (err?.code === '23514' || err?.code === '22P02') return res.status(400).json({ error: 'invalid_value' });
  console.error(err);
  res.status(500).json({ error: 'server_error' });
}
