/**
 * Creates or updates an organizer account.
 *   pnpm --filter @lightning/api organizer:create -- --email you@example.com --name "You" --password '...' [--admin]
 */
import { parseArgs } from 'node:util';
import { createDb } from '../db/client';
import { users } from '../db/schema';
import { hashPassword } from '../auth/crypto';

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    name: { type: 'string' },
    password: { type: 'string' },
    admin: { type: 'boolean', default: false },
  },
});

async function main() {
  const email = values.email?.trim().toLowerCase();
  if (!email || !values.password || values.password.length < 10) {
    throw new Error('Usage: --email <email> --password <at least 10 chars> [--name <name>] [--admin]');
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const { db, pool } = createDb(url);
  const role = values.admin ? 'admin' : 'organizer';
  const passwordHash = await hashPassword(values.password);
  await db
    .insert(users)
    .values({ email, name: values.name ?? null, role, passwordHash })
    .onConflictDoUpdate({ target: users.email, set: { role, passwordHash, name: values.name ?? null } });
  await pool.end();
  console.log(`${role} ${email} saved`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
