import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { pgConfig, type ConnectionOptions } from './connection';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;
/** A database handle or an open transaction; services accept either. */
export type DbOrTx = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

export function createDb(databaseUrl: string, opts: ConnectionOptions & { idleTimeoutMillis?: number } = {}) {
  const pool = new pg.Pool({
    ...pgConfig(databaseUrl, opts),
    max: opts.max ?? 10,
    idleTimeoutMillis: opts.idleTimeoutMillis ?? 10_000,
  });
  const db = drizzle(pool, { schema });
  return { pool, db };
}
