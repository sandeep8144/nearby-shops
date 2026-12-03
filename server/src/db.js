import pg from 'pg';

// Return DATE columns as 'YYYY-MM-DD' strings (no timezone shifting) and NUMERIC as numbers.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

/**
 * Hosted databases (Neon, Render, Supabase…) give one connection string: DATABASE_URL.
 * Locally the separate DB_* settings from server/.env are used.
 */
const url = process.env.DATABASE_URL;
const local = !url || /@(localhost|127\.0\.0\.1)[:/]/.test(url);

export const pool = new pg.Pool(
  url
    ? { connectionString: url, ssl: local ? undefined : { rejectUnauthorized: true }, max: 5, idleTimeoutMillis: 30_000 }
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        max: 10,
      },
);

export const q = (text, params) => pool.query(text, params);

/** Runs `fn` inside a transaction. */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (e) {
    await client.query('rollback');
    throw e;
  } finally {
    client.release();
  }
}
