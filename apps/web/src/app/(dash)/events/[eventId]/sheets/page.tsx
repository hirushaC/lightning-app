'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ImportSummaryDto, SheetSyncStatusDto } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { useSheets } from '@/lib/queries';
import { Button, Card, ErrorText, Field, Input, Select } from '@/components/ui';

/** Accepts a full Google Sheets URL or a bare spreadsheet id. */
function spreadsheetId(input: string) {
  return input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)?.[1] ?? input.trim();
}

const EMPTY = {
  sourceSpreadsheetId: '',
  sourceRange: 'Form Responses 1',
  emailColumn: '',
  nameColumn: '',
  phoneColumn: '',
  targetSpreadsheetId: '',
  targetWorksheet: 'Check-ins',
  autoImportMinutes: '',
};

export default function SheetsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const qc = useQueryClient();
  const status = useSheets(eventId);
  const [form, setForm] = useState(EMPTY);
  const [headers, setHeaders] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const cfg = status.data?.config;
  useEffect(() => {
    if (!cfg) return;
    setForm({
      sourceSpreadsheetId: cfg.sourceSpreadsheetId,
      sourceRange: cfg.sourceRange,
      emailColumn: cfg.emailColumn,
      nameColumn: cfg.nameColumn,
      phoneColumn: cfg.phoneColumn ?? '',
      targetSpreadsheetId: cfg.targetSpreadsheetId ?? '',
      targetWorksheet: cfg.targetWorksheet,
      autoImportMinutes: cfg.autoImportMinutes?.toString() ?? '',
    });
  }, [cfg]);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function run(label: string, fn: () => Promise<string | void>) {
    setBusy(label);
    setError(null);
    setNote(null);
    try {
      const msg = await fn();
      if (msg) setNote(msg);
      await qc.invalidateQueries({ queryKey: ['event', eventId] });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const loadHeaders = () =>
    run('preview', async () => {
      const r = await api<{ headers: string[]; rowCount: number }>(`/events/${eventId}/sheets/preview`, {
        method: 'POST',
        body: { spreadsheetId: spreadsheetId(form.sourceSpreadsheetId), range: form.sourceRange },
      });
      setHeaders(r.headers);
      const guess = (re: RegExp) => r.headers.find((h) => re.test(h)) ?? '';
      setForm((f) => ({
        ...f,
        emailColumn: f.emailColumn || guess(/e-?mail/i),
        nameColumn: f.nameColumn || guess(/name/i),
        phoneColumn: f.phoneColumn || guess(/phone|mobile|contact/i),
      }));
      return `Found ${r.headers.length} columns and ${r.rowCount} responses.`;
    });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void run('save', async () => {
      await api<{ sheets: SheetSyncStatusDto }>(`/events/${eventId}/sheets`, {
        method: 'PUT',
        body: {
          sourceSpreadsheetId: spreadsheetId(form.sourceSpreadsheetId),
          sourceRange: form.sourceRange,
          emailColumn: form.emailColumn,
          nameColumn: form.nameColumn,
          phoneColumn: form.phoneColumn || null,
          targetSpreadsheetId: form.targetSpreadsheetId ? spreadsheetId(form.targetSpreadsheetId) : null,
          targetWorksheet: form.targetWorksheet,
          autoImportMinutes: form.autoImportMinutes ? Number(form.autoImportMinutes) : null,
        },
      });
      return 'Saved.';
    });
  };

  const columnInput = (k: 'emailColumn' | 'nameColumn' | 'phoneColumn', optional = false) =>
    headers.length ? (
      <Select value={form[k]} onChange={set(k)} required={!optional}>
        <option value="">{optional ? 'not mapped' : 'choose a column'}</option>
        {headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </Select>
    ) : (
      <Input value={form[k]} onChange={set(k)} required={!optional} placeholder="exact header text" className="keep-case" />
    );

  const s = status.data;
  return (
    <div className="space-y-10">
      {s && !s.serviceAccountEmail && (
        <ErrorText>google sheets isn't connected to lightning yet, so importing and exporting are off. ask whoever set up lightning to add the google service account, then reload this page.</ErrorText>
      )}
      {s?.serviceAccountEmail && (
        <p className="notice">
          Share the response spreadsheet (and the export spreadsheet, if different) with{' '}
          <code className="keep-case break-all font-medium">{s.serviceAccountEmail}</code> as an <strong>Editor</strong>.
        </p>
      )}

      <Card title="connection">
        <form onSubmit={save} className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <Field label="form response spreadsheet" hint="Paste the spreadsheet URL or id.">
            <Input required value={form.sourceSpreadsheetId} onChange={set('sourceSpreadsheetId')} />
          </Field>
          <Field label="response worksheet or range" hint='Usually "Form Responses 1". Read-only: never written to.'>
            <div className="flex gap-2">
              <Input required className="keep-case" value={form.sourceRange} onChange={set('sourceRange')} />
              <Button type="button" variant="secondary" onClick={loadHeaders} disabled={!form.sourceSpreadsheetId || busy !== null}>
                load columns
              </Button>
            </div>
          </Field>
          <Field label="email column">{columnInput('emailColumn')}</Field>
          <Field label="name column">{columnInput('nameColumn')}</Field>
          <Field label="phone column (optional)">{columnInput('phoneColumn', true)}</Field>
          <Field label="auto-import every (minutes)" hint="Leave empty for manual imports only.">
            <Input type="number" min={5} max={1440} value={form.autoImportMinutes} onChange={set('autoImportMinutes')} />
          </Field>
          <Field label="export spreadsheet (optional)" hint="Defaults to the response spreadsheet.">
            <Input value={form.targetSpreadsheetId} onChange={set('targetSpreadsheetId')} />
          </Field>
          <Field label="export worksheet" hint="Created if missing and fully rewritten on each sync.">
            <Input required className="keep-case" value={form.targetWorksheet} onChange={set('targetWorksheet')} />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" variant="solid" disabled={busy !== null}>
              {busy === 'save' ? 'saving…' : 'save connection'}
            </Button>
          </div>
        </form>
      </Card>

      <ErrorText>{error}</ErrorText>
      {note && <p className="notice">{note}</p>}

      {s?.configured && (
        <div className="grid gap-10 md:grid-cols-2">
          <Card
            title="import registrations"
            actions={
              <Button
                disabled={busy !== null}
                onClick={() =>
                  run('import', async () => {
                    const { summary } = await api<{ summary: ImportSummaryDto }>(`/events/${eventId}/sheets/import`, { method: 'POST' });
                    const skipped = summary.skipped.length
                      ? ` Skipped rows: ${summary.skipped.map((x) => `${x.row} (${x.reason})`).join(', ')}.`
                      : '';
                    return `Imported: ${summary.inserted} new, ${summary.updated} updated, ${summary.unchanged} unchanged.${skipped}`;
                  })
                }
              >
                {busy === 'import' ? 'importing…' : 'import now'}
              </Button>
            }
          >
            <SyncLine at={s.lastImportedAt} status={s.lastImportStatus} error={s.lastImportError} />
          </Card>
          <Card
            title="export check-ins and clans"
            actions={
              <Button
                disabled={busy !== null}
                onClick={() =>
                  run('export', async () => {
                    const r = await api<{ rows: number }>(`/events/${eventId}/sheets/export`, { method: 'POST' });
                    return `Exported ${r.rows} rows.`;
                  })
                }
              >
                {busy === 'export' ? 'exporting…' : 'export now'}
              </Button>
            }
          >
            <SyncLine at={s.lastExportedAt} status={s.lastExportStatus} error={s.lastExportError} />
            <p className="mt-3 text-sm leading-relaxed tracking-[0.04em] text-dim">
              {s.exportPending ? 'Changes pending: the server will export within a few seconds.' : 'Up to date.'} Exports
              run automatically after every check-in or clan change.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}

function SyncLine({ at, status, error }: { at: string | null; status: string | null; error: string | null }) {
  return (
    <div className="space-y-1.5 text-sm tracking-[0.04em]">
      <div>
        last success: <span className="font-medium">{fmtDateTime(at)}</span>
      </div>
      {status && <div className="text-dim">status: {status}</div>}
      {error && <div className="font-medium">error: {error}</div>}
    </div>
  );
}
