import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { ImportSummaryDto } from '@lightning/shared';
import type { Db } from '../../db/client';
import { participants, sheetConfigs } from '../../db/schema';
import { AppError, badRequest } from '../../errors';
import { notifyLive } from '../realtime';
import { markExportDirty } from './dirty';
import type { SheetsGateway } from './gateway';

export interface ColumnMapping {
  emailColumn: string;
  nameColumn: string;
  phoneColumn?: string | null;
}

export interface ParsedRegistration {
  email: string;
  fullName: string;
  phone: string | null;
  formData: Record<string, string>;
  sourceRow: number;
}

const emailSchema = z.email();
const norm = (s: string) => s.trim().toLowerCase();

/**
 * Turns raw Google Form response values into registrations. The first row must be the header
 * row. When an address appears more than once, the latest response (lowest on the sheet) wins.
 */
export function parseResponses(values: string[][], mapping: ColumnMapping) {
  const [header, ...rows] = values;
  if (!header || header.length === 0) throw badRequest('The response sheet is empty (no header row found)');
  const headers = header.map((h) => h.trim());
  const find = (col: string) => headers.findIndex((h) => norm(h) === norm(col));

  const emailIdx = find(mapping.emailColumn);
  const nameIdx = find(mapping.nameColumn);
  const phoneIdx = mapping.phoneColumn ? find(mapping.phoneColumn) : -1;
  const missing = [
    emailIdx < 0 && mapping.emailColumn,
    nameIdx < 0 && mapping.nameColumn,
    mapping.phoneColumn && phoneIdx < 0 && mapping.phoneColumn,
  ].filter(Boolean);
  if (missing.length) {
    throw new AppError(400, 'sheet_columns_missing', `Columns not found in sheet header: ${missing.join(', ')}`, {
      available: headers,
    });
  }

  const byEmail = new Map<string, ParsedRegistration>();
  const skipped: ImportSummaryDto['skipped'] = [];
  rows.forEach((row, i) => {
    const sourceRow = i + 2; // 1-based, after the header row
    const cell = (idx: number) => (idx >= 0 ? (row[idx] ?? '').trim() : '');
    if (row.every((c) => !c || !c.trim())) return;
    const email = cell(emailIdx).toLowerCase();
    if (!email) return skipped.push({ row: sourceRow, reason: 'Missing email' });
    if (!emailSchema.safeParse(email).success) return skipped.push({ row: sourceRow, reason: `Invalid email "${email}"` });
    const fullName = cell(nameIdx);
    if (!fullName) return skipped.push({ row: sourceRow, reason: 'Missing name' });
    const formData: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) formData[h] = (row[idx] ?? '').trim();
    });
    byEmail.set(email, { email, fullName, phone: cell(phoneIdx) || null, formData, sourceRow });
  });
  return { records: [...byEmail.values()], skipped };
}

/** Postgres jsonb does not preserve key order, so compare as maps. */
function sameData(a: Record<string, string>, b: Record<string, string>) {
  const ak = Object.keys(a);
  return ak.length === Object.keys(b).length && ak.every((k) => Object.hasOwn(b, k) && a[k] === b[k]);
}

export async function importParticipants(db: Db, gateway: SheetsGateway | null, eventId: string): Promise<ImportSummaryDto> {
  const config = await db.query.sheetConfigs.findFirst({ where: eq(sheetConfigs.eventId, eventId) });
  if (!config) throw badRequest('Google Sheets is not configured for this event');
  if (!gateway) throw new AppError(503, 'sheets_unavailable', 'Google Sheets credentials are not configured on the server');

  try {
    const values = await gateway.getValues(config.sourceSpreadsheetId, config.sourceRange);
    const { records, skipped } = parseResponses(values, config);
    const summary: ImportSummaryDto = { inserted: 0, updated: 0, unchanged: 0, skipped };

    await db.transaction(async (tx) => {
      const existing = records.length
        ? await tx.query.participants.findMany({
            where: and(eq(participants.eventId, eventId), inArray(participants.email, records.map((r) => r.email))),
          })
        : [];
      const byEmail = new Map(existing.map((p) => [p.email, p]));
      const toInsert: (typeof participants.$inferInsert)[] = [];
      for (const r of records) {
        const prev = byEmail.get(r.email);
        if (!prev) {
          toInsert.push({ eventId, ...r, source: 'sheet' });
          continue;
        }
        if (prev.fullName === r.fullName && prev.phone === r.phone && sameData(prev.formData, r.formData) && prev.sourceRow === r.sourceRow) {
          summary.unchanged++;
          continue;
        }
        await tx
          .update(participants)
          .set({ fullName: r.fullName, phone: r.phone, formData: r.formData, sourceRow: r.sourceRow, source: 'sheet', updatedAt: new Date() })
          .where(eq(participants.id, prev.id));
        summary.updated++;
      }
      for (let i = 0; i < toInsert.length; i += 500) {
        await tx.insert(participants).values(toInsert.slice(i, i + 500)).onConflictDoNothing();
      }
      summary.inserted = toInsert.length;
      await tx
        .update(sheetConfigs)
        .set({
          lastImportedAt: new Date(),
          lastImportStatus: `ok: ${summary.inserted} new, ${summary.updated} updated, ${skipped.length} skipped`,
          lastImportError: null,
        })
        .where(eq(sheetConfigs.eventId, eventId));
      if (summary.inserted || summary.updated) {
        await markExportDirty(tx, eventId);
        await notifyLive(tx, { type: 'participants_changed', eventId });
      }
      await notifyLive(tx, { type: 'sheet_status', eventId });
    });
    return summary;
  } catch (err) {
    await db
      .update(sheetConfigs)
      .set({ lastImportStatus: 'error', lastImportError: err instanceof Error ? err.message.slice(0, 1000) : String(err) })
      .where(eq(sheetConfigs.eventId, eventId));
    await notifyLive(db, { type: 'sheet_status', eventId });
    throw err;
  }
}
