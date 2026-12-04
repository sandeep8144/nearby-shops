// Creates (or resets the password of) a platform admin.
// Usage: npm run admin:create
import bcrypt from 'bcryptjs';
import { createInterface } from 'node:readline/promises';

import { pool } from '../src/db.js';

const rl = createInterface({ input: process.stdin, output: process.stdout });
const email = (await rl.question('Admin email: ')).trim().toLowerCase();
const name = (await rl.question('Your name: ')).trim() || 'Admin';
const password = await rl.question('Password (min 8 characters): ');
rl.close();

if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Invalid email');
if (password.length < 8) throw new Error('Password must be at least 8 characters');

const hash = await bcrypt.hash(password, 12);
await pool.query(
  `insert into admins (email, name, password_hash) values ($1, $2, $3)
   on conflict (email) do update set name = excluded.name, password_hash = excluded.password_hash, role = 'owner',
     setup_code = null, setup_kind = null, setup_expires_at = null`,
  [email, name, hash],
);
console.log(`✔ Admin ${email} is ready. Open the app at /admin to sign in.`);
await pool.end();
