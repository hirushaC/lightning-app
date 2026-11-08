import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sheetConfigSchema, type SheetSyncStatusDto } from '@lightning/shared';
import type { AppContext } from '../context';
import { sheetConfigs } from '../db/schema';
import { AppError } from '../errors';
import { requireOrganizer } from '../http/auth';
import { parse } from '../http/validate';
import { requireEventAccess } from '../services/events';
import { notifyLive } from '../services/realtime';
import { assertTargetIsSeparate, exportEvent } from '../services/sheets/exporter';
import { importParticipants } from '../services/sheets/importer';

type EventParams = { Params: { eventId: string } };

const previewSchema = z.object({ spreadsheetId: z.string().min(10), range: z.string().min(1) });

export async function sheetRoutes(app: FastifyInstance, ctx: AppContext) {
  const access = (req: Parameters<typeof requireOrganizer>[0], eventId: string) =>
    requireEventAccess(ctx.db, requireOrganizer(req), eventId);

  async function status(eventId: string): Promise<SheetSyncStatusDto> {
    const c = await ctx.db.query.sheetConfigs.findFirst({ where: eq(sheetConfigs.eventId, eventId) });
    return {
      configured: !!c,
      serviceAccountEmail: ctx.sheets?.serviceAccountEmail ?? null,
      config: c
        ? {
            sourceSpreadsheetId: c.sourceSpreadsheetId,
            sourceRange: c.sourceRange,
            emailColumn: c.emailColumn,
            nameColumn: c.nameColumn,
            phoneColumn: c.phoneColumn,
            targetSpreadsheetId: c.targetSpreadsheetId,
            targetWorksheet: c.targetWorksheet,
            autoImportMinutes: c.autoImportMinutes,
          }
        : null,
      lastImportedAt: c?.lastImportedAt?.toISOString() ?? null,
      lastImportStatus: c?.lastImportStatus ?? null,
      lastImportError: c?.lastImportError ?? null,
      lastExportedAt: c?.lastExportedAt?.toISOString() ?? null,
      lastExportStatus: c?.lastExportStatus ?? null,
      lastExportError: c?.lastExportError ?? null,
      exportPending: c?.exportDirty ?? false,
    };
  }

  app.get<EventParams>('/events/:eventId/sheets', async (req) => {
    const event = await access(req, req.params.eventId);
    return { sheets: await status(event.id) };
  });

  app.put<EventParams>('/events/:eventId/sheets', async (req) => {
    const event = await access(req, req.params.eventId);
    const input = parse(sheetConfigSchema, req.body);
    assertTargetIsSeparate(input);
    const values = {
      sourceSpreadsheetId: input.sourceSpreadsheetId,
      sourceRange: input.sourceRange,
      emailColumn: input.emailColumn,
      nameColumn: input.nameColumn,
      phoneColumn: input.phoneColumn ?? null,
      targetSpreadsheetId: input.targetSpreadsheetId ?? null,
      targetWorksheet: input.targetWorksheet,
      autoImportMinutes: input.autoImportMinutes ?? null,
      exportDirty: true,
      exportRequestedAt: new Date(),
      updatedAt: new Date(),
    };
    await ctx.db
      .insert(sheetConfigs)
      .values({ eventId: event.id, ...values })
      .onConflictDoUpdate({ target: sheetConfigs.eventId, set: values });
    await notifyLive(ctx.db, { type: 'sheet_status', eventId: event.id });
    return { sheets: await status(event.id) };
  });

  app.delete<EventParams>('/events/:eventId/sheets', async (req, reply) => {
    const event = await access(req, req.params.eventId);
    await ctx.db.delete(sheetConfigs).where(eq(sheetConfigs.eventId, event.id));
    return reply.status(204).send();
  });

  /** Reads the header row so organizers can pick the email and name columns. */
  app.post<EventParams>('/events/:eventId/sheets/preview', async (req) => {
    await access(req, req.params.eventId);
    const { spreadsheetId, range } = parse(previewSchema, req.body);
    if (!ctx.sheets) throw new AppError(503, 'sheets_unavailable', 'Google Sheets credentials are not configured on the server');
    try {
      const values = await ctx.sheets.getValues(spreadsheetId, range);
      return { headers: values[0] ?? [], rowCount: Math.max(0, values.length - 1), sample: values.slice(1, 4) };
    } catch (err) {
      throw new AppError(502, 'sheets_error', `Could not read the sheet: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  app.post<EventParams>('/events/:eventId/sheets/import', async (req) => {
    const event = await access(req, req.params.eventId);
    return { summary: await importParticipants(ctx.db, ctx.sheets, event.id) };
  });

  app.post<EventParams>('/events/:eventId/sheets/export', async (req) => {
    const event = await access(req, req.params.eventId);
    try {
      return await exportEvent(ctx.db, ctx.sheets, event.id);
    } catch (err) {
      if (err instanceof AppError) throw err;
      await ctx.db
        .update(sheetConfigs)
        .set({ lastExportStatus: 'error', lastExportError: err instanceof Error ? err.message : String(err) })
        .where(eq(sheetConfigs.eventId, event.id));
      throw new AppError(502, 'sheets_error', `Export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  });
}
