import { eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { sheetConfigs } from '../../db/schema';
import { notifyLive } from '../realtime';
import { exportEvent } from './exporter';
import type { SheetsGateway } from './gateway';
import { importParticipants } from './importer';

const EXPORT_DEBOUNCE_SECONDS = 2;
const RETRY_DELAY_SECONDS = 60;

interface Logger {
  info(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
}

/**
 * Pushes check-in and clan results to Google Sheets and runs scheduled form imports.
 * Work is claimed with FOR UPDATE SKIP LOCKED, so several API instances can run the worker safely.
 * Sheets failures never affect check-in: they are retried and surfaced on the dashboard.
 */
export class SheetsWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly db: Db,
    private readonly gateway: SheetsGateway | null,
    private readonly intervalMs: number,
    private readonly log: Logger,
  ) {}

  start() {
    if (!this.gateway || this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick() {
    if (this.running || !this.gateway) return;
    this.running = true;
    try {
      for (let i = 0; i < 10; i++) {
        const eventId = await this.claimExport();
        if (!eventId) break;
        await this.runExport(eventId);
      }
      for (let i = 0; i < 5; i++) {
        const eventId = await this.claimImport();
        if (!eventId) break;
        await importParticipants(this.db, this.gateway, eventId).catch((err) =>
          this.log.error({ err, eventId }, 'scheduled sheet import failed'),
        );
      }
    } catch (err) {
      this.log.error({ err }, 'sheets worker tick failed');
    } finally {
      this.running = false;
    }
  }

  private async claimExport(): Promise<string | null> {
    const res = await this.db.execute<{ event_id: string }>(sql`
      update sheet_configs set export_dirty = false, updated_at = now()
      where event_id = (
        select event_id from sheet_configs
        where export_dirty
          and (export_requested_at is null or export_requested_at < now() - make_interval(secs => ${EXPORT_DEBOUNCE_SECONDS}))
        order by export_requested_at nulls first
        limit 1
        for update skip locked
      )
      returning event_id`);
    return res.rows[0]?.event_id ?? null;
  }

  private async claimImport(): Promise<string | null> {
    const res = await this.db.execute<{ event_id: string }>(sql`
      update sheet_configs set last_import_attempt_at = now()
      where event_id = (
        select event_id from sheet_configs
        where auto_import_minutes is not null
          and (last_import_attempt_at is null or last_import_attempt_at < now() - make_interval(mins => auto_import_minutes))
        limit 1
        for update skip locked
      )
      returning event_id`);
    return res.rows[0]?.event_id ?? null;
  }

  private async runExport(eventId: string) {
    try {
      await exportEvent(this.db, this.gateway, eventId);
    } catch (err) {
      this.log.error({ err, eventId }, 'sheet export failed; will retry');
      await this.db
        .update(sheetConfigs)
        .set({
          exportDirty: true,
          // Back off: the claim query waits until this timestamp is old enough.
          exportRequestedAt: new Date(Date.now() + RETRY_DELAY_SECONDS * 1000),
          lastExportStatus: 'error',
          lastExportError: err instanceof Error ? err.message.slice(0, 1000) : String(err),
        })
        .where(eq(sheetConfigs.eventId, eventId));
      await notifyLive(this.db, { type: 'sheet_status', eventId });
    }
  }
}
