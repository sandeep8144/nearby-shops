// Creates the database named in DB_NAME (if missing) and applies db/schema.sql.
// Usage: npm run db:setup
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;
if (!DB_NAME || !/^[a-z_][a-z0-9_]*$/.test(DB_NAME)) {
  console.error('DB_NAME must be lowercase letters, digits and underscores.');
  process.exit(1);
}
const base = { host: DB_HOST, port: Number(DB_PORT || 5432), user: DB_USER, password: DB_PASSWORD };

const admin = new pg.Client({ ...base, database: 'postgres' });
await admin.connect();
const exists = await admin.query('select pg_encoding_to_char(encoding) as enc from pg_database where datname = $1', [DB_NAME]);
if (exists.rowCount === 0) {
  // UTF-8 is required for Odia, Hindi, Arabic, Chinese… The Windows default (WIN1252) cannot store them.
  try {
    await admin.query(
      `create database "${DB_NAME}" template template0 encoding 'UTF8' locale_provider builtin builtin_locale 'C.UTF-8' lc_collate 'C' lc_ctype 'C'`,
    );
  } catch {
    // PostgreSQL < 17 has no builtin locale provider.
    await admin.query(`create database "${DB_NAME}" template template0 encoding 'UTF8' lc_collate 'C' lc_ctype 'C'`);
  }
  console.log(`✔ Created database ${DB_NAME} (UTF-8)`);
} else if (exists.rows[0].enc !== 'UTF8') {
  console.error(`✖ Database ${DB_NAME} exists but uses ${exists.rows[0].enc}. It must be UTF8 — drop it or choose another DB_NAME.`);
  process.exit(1);
} else {
  console.log(`• Database ${DB_NAME} already exists (UTF-8)`);
}
await admin.end();

const db = new pg.Client({ ...base, database: DB_NAME });
await db.connect();
await db.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
const { rows } = await db.query(
  "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
);
console.log(`✔ Schema applied: ${rows.map((r) => r.table_name).join(', ')}`);
await db.end();
