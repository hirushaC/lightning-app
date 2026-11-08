import { auth as googleAuth, sheets, type sheets_v4 } from '@googleapis/sheets';

export type CellValue = string | number | boolean | null;

/** The only surface of Google Sheets the backend uses. Faked in tests. */
export interface SheetsGateway {
  readonly serviceAccountEmail: string | null;
  getValues(spreadsheetId: string, range: string): Promise<string[][]>;
  /** Creates the worksheet if needed, then replaces its entire contents. */
  replaceWorksheet(spreadsheetId: string, worksheet: string, rows: CellValue[][]): Promise<void>;
}

/** Quotes a worksheet name for A1 notation. */
export function quoteSheetName(name: string) {
  return `'${name.replace(/'/g, "''")}'`;
}

/** Accepts either a bare worksheet name ("Form Responses 1") or a full A1 range ("Sheet1!A1:Z"). */
export function toA1Range(rangeOrSheet: string) {
  return rangeOrSheet.includes('!') ? rangeOrSheet : quoteSheetName(rangeOrSheet);
}

/** The worksheet name referenced by a range, used to stop exports from overwriting form responses. */
export function worksheetOf(rangeOrSheet: string) {
  const name = rangeOrSheet.includes('!') ? rangeOrSheet.slice(0, rangeOrSheet.lastIndexOf('!')) : rangeOrSheet;
  return name.replace(/^'(.*)'$/, '$1').replace(/''/g, "'");
}

function parseCredentials(raw: string) {
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  const json = JSON.parse(text) as { client_email?: string; private_key?: string };
  if (!json.client_email || !json.private_key) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is missing client_email or private_key');
  return json as { client_email: string; private_key: string };
}

export function createGoogleSheetsGateway(serviceAccountJson: string): SheetsGateway {
  const credentials = parseCredentials(serviceAccountJson);
  const auth = new googleAuth.GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  const api: sheets_v4.Sheets = sheets({ version: 'v4', auth });

  return {
    serviceAccountEmail: credentials.client_email,

    async getValues(spreadsheetId, range) {
      const res = await api.spreadsheets.values.get({
        spreadsheetId,
        range: toA1Range(range),
        valueRenderOption: 'FORMATTED_VALUE',
      });
      return (res.data.values ?? []).map((row) => row.map((v) => (v == null ? '' : String(v))));
    },

    async replaceWorksheet(spreadsheetId, worksheet, rows) {
      const meta = await api.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
      const exists = meta.data.sheets?.some((s) => s.properties?.title === worksheet);
      if (!exists) {
        await api.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: { requests: [{ addSheet: { properties: { title: worksheet } } }] },
        });
      }
      const range = quoteSheetName(worksheet);
      await api.spreadsheets.values.clear({ spreadsheetId, range });
      await api.spreadsheets.values.update({
        spreadsheetId,
        range: `${range}!A1`,
        valueInputOption: 'RAW',
        requestBody: { values: rows },
      });
    },
  };
}
