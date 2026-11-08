import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { checkIns, clanAssignments, clans, events, participants, sheetConfigs } from '../../db/schema';
import { AppError, badRequest, notFound } from '../../errors';
import { notifyLive } from '../realtime';
import { worksheetOf, type CellValue, type SheetsGateway } from './gateway';

export const EXPORT_HEADER = [
  'Email',
  'Full name',
  'Checked in',
  'Checked in at (UTC)',
  'Checked in at (local)',
  'Check-in method',
  'Distance (m)',
  'Accuracy (m)',
  'Clan',
  'Clan assigned at (UTC)',
  'Clan assignment',
  'Exported at (UTC)',
];

function formatLocal(d: Date, timeZone: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'medium', timeStyle: 'medium' }).format(d);
  } catch {
    return d.toISOString();
  }
}

export function assertTargetIsSeparate(config: {
  sourceSpreadsheetId: string;
  sourceRange: string;
  targetSpreadsheetId?: string | null;
  targetWorksheet: string;
}) {
  const target = config.targetSpreadsheetId || config.sourceSpreadsheetId;
  if (target === config.sourceSpreadsheetId && worksheetOf(config.sourceRange) === config.targetWorksheet) {
    throw badRequest('The export worksheet must be different from the form response worksheet');
  }
}

/** The database is the source of truth; the export worksheet is a full, idempotent snapshot of it. */
export async function buildExportRows(db: Db, eventId: string, now = new Date()): Promise<CellValue[][]> {
  const event = await db.query.events.findFirst({ where: eq(events.id, eventId) });
  if (!event) throw notFound('Event');
  const rows = await db
    .select({
      email: participants.email,
      fullName: participants.fullName,
      checkedInAt: checkIns.checkedInAt,
      method: checkIns.method,
      distanceM: checkIns.distanceM,
      accuracyM: checkIns.accuracyM,
      clanName: clans.name,
      assignedAt: clanAssignments.assignedAt,
      assignMethod: clanAssignments.method,
    })
    .from(participants)
    .leftJoin(
      checkIns,
      and(eq(checkIns.participantId, participants.id), eq(checkIns.eventId, participants.eventId), isNull(checkIns.revokedAt)),
    )
    .leftJoin(
      clanAssignments,
      and(eq(clanAssignments.participantId, participants.id), eq(clanAssignments.eventId, participants.eventId)),
    )
    .leftJoin(clans, eq(clans.id, clanAssignments.clanId))
    .where(eq(participants.eventId, eventId))
    .orderBy(asc(sql`lower(${participants.fullName})`), asc(participants.email));

  const exportedAt = now.toISOString();
  const round = (n: number | null) => (n == null ? '' : Math.round(n * 10) / 10);
  return [
    EXPORT_HEADER,
    ...rows.map((r) => [
      r.email,
      r.fullName,
      r.checkedInAt ? 'Yes' : 'No',
      r.checkedInAt ? r.checkedInAt.toISOString() : '',
      r.checkedInAt ? formatLocal(r.checkedInAt, event.timezone) : '',
      r.method ?? '',
      round(r.distanceM),
      round(r.accuracyM),
      r.clanName ?? '',
      r.assignedAt ? r.assignedAt.toISOString() : '',
      r.assignMethod ?? '',
      exportedAt,
    ]),
  ];
}

export async function exportEvent(db: Db, gateway: SheetsGateway | null, eventId: string) {
  const config = await db.query.sheetConfigs.findFirst({ where: eq(sheetConfigs.eventId, eventId) });
  if (!config) throw badRequest('Google Sheets is not configured for this event');
  if (!gateway) throw new AppError(503, 'sheets_unavailable', 'Google Sheets credentials are not configured on the server');
  assertTargetIsSeparate(config);
  const rows = await buildExportRows(db, eventId);
  await gateway.replaceWorksheet(config.targetSpreadsheetId || config.sourceSpreadsheetId, config.targetWorksheet, rows);
  await db
    .update(sheetConfigs)
    .set({ lastExportedAt: new Date(), lastExportStatus: `ok: ${rows.length - 1} rows`, lastExportError: null })
    .where(eq(sheetConfigs.eventId, eventId));
  await notifyLive(db, { type: 'sheet_status', eventId });
  return { rows: rows.length - 1 };
}
