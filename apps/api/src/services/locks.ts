import { sql } from 'drizzle-orm';
import type { DbOrTx } from '../db/client';

/**
 * Serialises check-in and clan-assignment work for one event across all API instances.
 * Released automatically when the surrounding transaction ends.
 */
export async function lockEvent(tx: DbOrTx, eventId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${eventId}, 42))`);
}
