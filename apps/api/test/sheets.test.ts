import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { clans, participants, sheetConfigs } from '../src/db/schema';
import { parseResponses } from '../src/services/sheets/importer';
import { worksheetOf } from '../src/services/sheets/gateway';
import { SheetsWorker } from '../src/services/sheets/worker';
import { EXPORT_HEADER } from '../src/services/sheets/exporter';
import { bearer, createEvent, createHarness, createOrganizer, fix, login, participantToken, type Harness } from './helpers';

const FORM = [
  ['Timestamp', 'Email Address', 'Full Name', 'Phone', 'T-shirt size'],
  ['2026/11/01 10:00', 'Amal@Example.com', 'Amal Perera', '0771', 'M'],
  ['2026/11/01 10:05', 'nimal@example.com', 'Nimal Silva', '', 'L'],
  ['2026/11/01 10:06', 'not-an-email', 'Bad Row', '', 'S'],
  ['2026/11/01 10:07', '', 'No Email', '', 'S'],
  ['2026/11/02 09:00', 'amal@example.com', 'Amal K. Perera', '0772', 'L'],
];

describe('parseResponses', () => {
  it('maps columns by header, normalises email, and lets the latest response win', () => {
    const { records, skipped } = parseResponses(FORM, { emailColumn: 'email address', nameColumn: 'Full Name', phoneColumn: 'Phone' });
    expect(records).toHaveLength(2);
    const amal = records.find((r) => r.email === 'amal@example.com')!;
    expect(amal).toMatchObject({ fullName: 'Amal K. Perera', phone: '0772', sourceRow: 6 });
    expect(amal.formData['T-shirt size']).toBe('L');
    expect(skipped.map((s) => s.row)).toEqual([4, 5]);
  });

  it('fails clearly when a mapped column is missing', () => {
    expect(() => parseResponses(FORM, { emailColumn: 'E-mail', nameColumn: 'Full Name' })).toThrow(/E-mail/);
  });
});

describe('worksheetOf', () => {
  it('extracts the sheet name from ranges', () => {
    expect(worksheetOf('Form Responses 1')).toBe('Form Responses 1');
    expect(worksheetOf("'Form Responses 1'!A1:Z")).toBe('Form Responses 1');
    expect(worksheetOf("'Bob''s'!A:C")).toBe("Bob's");
  });
});

let h: Harness;
beforeEach(async () => {
  await h?.close();
  h = await createHarness();
});
afterAll(() => h?.close());

describe('Google Sheets sync', () => {
  async function setup() {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    const token = await login(h, org.email);
    const cfg = await h.app.inject({
      method: 'PUT',
      url: `/api/v1/events/${event.id}/sheets`,
      headers: bearer(token),
      payload: {
        sourceSpreadsheetId: 'spreadsheet-123456',
        sourceRange: 'Form Responses 1',
        emailColumn: 'Email Address',
        nameColumn: 'Full Name',
        phoneColumn: 'Phone',
      },
    });
    expect(cfg.statusCode).toBe(200);
    return { org, event, token };
  }

  it('refuses to export over the form response worksheet', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    const token = await login(h, org.email);
    const res = await h.app.inject({
      method: 'PUT',
      url: `/api/v1/events/${event.id}/sheets`,
      headers: bearer(token),
      payload: { sourceSpreadsheetId: 'spreadsheet-123456', sourceRange: 'Form Responses 1', emailColumn: 'E', nameColumn: 'N', targetWorksheet: 'Form Responses 1' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('imports idempotently and exports check-in + clan results to a separate worksheet', async () => {
    const { event, token } = await setup();
    h.sheets.source = FORM;
    const first = await h.app.inject({ method: 'POST', url: `/api/v1/events/${event.id}/sheets/import`, headers: bearer(token) });
    expect(first.json().summary).toMatchObject({ inserted: 2, updated: 0 });
    const second = await h.app.inject({ method: 'POST', url: `/api/v1/events/${event.id}/sheets/import`, headers: bearer(token) });
    expect(second.json().summary).toMatchObject({ inserted: 0, updated: 0, unchanged: 2 });
    expect(await h.db.select().from(participants).where(eq(participants.eventId, event.id))).toHaveLength(2);

    await h.db.insert(clans).values({ eventId: event.id, name: 'Thunder' });
    const pToken = await participantToken(h, 'amal@example.com');
    const ci = await h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in`, headers: bearer(pToken), payload: fix(4) });
    expect(ci.json().outcome).toBe('checked_in');

    // Bypass the worker debounce for the test.
    await h.db.update(sheetConfigs).set({ exportRequestedAt: new Date(Date.now() - 10_000) });
    const worker = new SheetsWorker(h.db, h.sheets, 1000, { info: () => {}, error: () => {} });
    await worker.tick();

    const rows = h.sheets.written.get('spreadsheet-123456/Check-ins')!;
    expect(rows[0]).toEqual(EXPORT_HEADER);
    const amal = rows.find((r) => r[0] === 'amal@example.com')!;
    const nimal = rows.find((r) => r[0] === 'nimal@example.com')!;
    expect(amal[2]).toBe('Yes');
    expect(amal[8]).toBe('Thunder');
    expect(nimal[2]).toBe('No');
    const cfg = await h.db.query.sheetConfigs.findFirst();
    expect(cfg?.exportDirty).toBe(false);
    expect(cfg?.lastExportStatus).toMatch(/^ok/);
  });

  it('keeps the export pending and records the error when Sheets fails', async () => {
    const { event } = await setup();
    h.sheets.failWrites = true;
    await h.db.update(sheetConfigs).set({ exportRequestedAt: new Date(Date.now() - 10_000) });
    const worker = new SheetsWorker(h.db, h.sheets, 1000, { info: () => {}, error: () => {} });
    await worker.tick();
    const cfg = await h.db.query.sheetConfigs.findFirst({ where: eq(sheetConfigs.eventId, event.id) });
    expect(cfg?.exportDirty).toBe(true);
    expect(cfg?.lastExportError).toMatch(/quota/);
  });
});
