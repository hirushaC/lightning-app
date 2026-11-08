import { eq } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { sheetConfigs } from '../../db/schema';

/** Flags the event's export worksheet for a rewrite by the background worker. */
export async function markExportDirty(db: DbOrTx, eventId: string) {
  await db
    .update(sheetConfigs)
    .set({ exportDirty: true, exportRequestedAt: new Date() })
    .where(eq(sheetConfigs.eventId, eventId));
}
