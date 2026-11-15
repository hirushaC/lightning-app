'use client';

import { useMemo, useRef, useState } from 'react';
import type { ImportResultDto } from '@lightning/shared';
import { errorMessage } from '@/lib/api';
import { parseCsv, toCsv } from '@/lib/csv';
import { Button, ErrorText } from './ui';

export interface ImportField {
  key: string;
  label: string;
  required?: boolean;
  /** Header names that map to this field automatically (matched loosely, ignoring case and punctuation). */
  guess: RegExp;
}

type Built<T> = { ok: T } | { error: string };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Upload a CSV, check which column is which, see what will happen, then import. Rows that fail
 * validation are listed with their line number and skipped; nothing is sent until the person
 * presses import.
 */
export function CsvImport<T>({
  fields,
  build,
  onImport,
  template,
  noun,
  maxRows,
  needs,
}: {
  fields: ImportField[];
  /** Turns one row (field key to cell, plus the leftover columns) into what the API takes. */
  build: (values: Record<string, string>, extra: Record<string, string>) => Built<T>;
  onImport: (rows: T[]) => Promise<ImportResultDto>;
  template: { name: string; rows: string[][] };
  /** "runner" or "organiser", used in the summary. */
  noun: string;
  maxRows: number;
  /** What must be matched before import, when it is more than "every required field", e.g. a name OR first name. */
  needs?: { text: string; met: (mapped: (key: string) => boolean) => boolean }[];
}) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [table, setTable] = useState<string[][] | null>(null);
  const [map, setMap] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResultDto | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setResult(null);
    if (file.size > 3 * 1024 * 1024) return setError('that file is over 3 mb. split it into smaller files.');
    const rows = parseCsv(await file.text());
    if (rows.length < 2) return setError('that file has no rows under the header line.');
    const headers = rows[0]!.map(norm);
    const guessed: Record<string, number> = {};
    for (const f of fields) {
      const i = headers.findIndex((h, idx) => f.guess.test(h) && !Object.values(guessed).includes(idx));
      if (i >= 0) guessed[f.key] = i;
    }
    setFileName(file.name);
    setTable(rows);
    setMap(guessed);
  }

  const parsed = useMemo(() => {
    if (!table) return null;
    const used = new Set(Object.values(map));
    const headers = table[0]!;
    const ok: T[] = [];
    const bad: { line: number; reason: string }[] = [];
    table.slice(1).forEach((r, idx) => {
      const values: Record<string, string> = {};
      for (const f of fields) values[f.key] = map[f.key] != null ? (r[map[f.key]!] ?? '') : '';
      const extra: Record<string, string> = {};
      headers.forEach((h, i) => {
        if (!used.has(i) && h && r[i]) extra[h] = r[i]!;
      });
      const out = build(values, extra);
      if ('ok' in out) ok.push(out.ok);
      else bad.push({ line: idx + 2, reason: out.error });
    });
    return { ok, bad };
  }, [table, map, fields, build]);

  const mapped = (key: string) => map[key] != null;
  const missing = needs
    ? needs.filter((n) => !n.met(mapped)).map((n) => n.text)
    : fields.filter((f) => f.required && !mapped(f.key)).map((f) => f.label);
  const needText = needs ? needs.map((n) => n.text) : fields.filter((f) => f.required).map((f) => f.label);

  async function submit() {
    if (!parsed?.ok.length) return;
    setBusy(true);
    setError(null);
    try {
      let total: ImportResultDto = { added: 0, existing: 0, duplicates: 0 };
      // Large lists go up in batches so one request never gets too big.
      for (let i = 0; i < parsed.ok.length; i += maxRows) {
        const r = await onImport(parsed.ok.slice(i, i + maxRows));
        total = { added: total.added + r.added, existing: total.existing + r.existing, duplicates: total.duplicates + r.duplicates };
      }
      setResult(total);
      setTable(null);
      setFileName(null);
      if (input.current) input.current.value = '';
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([toCsv(template.rows)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = template.name;
    a.click();
    URL.revokeObjectURL(url);
  }

  const plural = (n: number) => `${n} ${noun}${n === 1 ? '' : 's'}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="btn btn-quiet cursor-pointer">
          {fileName ? 'choose a different file' : 'choose a csv file'}
          <input ref={input} type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        <button type="button" className="btn btn-ghost" onClick={downloadTemplate}>
          download a template
        </button>
      </div>
      <p className="text-sm leading-relaxed text-dim">
        export from google sheets or excel as csv. the first line must be the column names. needs{' '}
        {needText.join(' and ')}; other columns are optional.
      </p>

      {result && (
        <p role="status" className="notice bg-ink/30 font-medium">
          added {plural(result.added)}.
          {result.existing ? ` ${plural(result.existing)} ${result.existing === 1 ? 'was' : 'were'} already here.` : ''}
          {result.duplicates ? ` ${result.duplicates} repeated ${result.duplicates === 1 ? 'row was' : 'rows were'} skipped.` : ''}
        </p>
      )}

      {table && parsed && (
        <div className="space-y-5">
          <p className="text-[15px]">
            <span className="keep-case font-medium">{fileName}</span> · {table.length - 1} rows
          </p>
          <fieldset className="grid gap-4 sm:grid-cols-3">
            <legend className="label mb-3">match the columns</legend>
            {fields.map((f) => (
              <label key={f.key} className="block space-y-1">
                <span className="label block">
                  {f.label}
                  {f.required ? '' : ' (optional)'}
                </span>
                <select
                  className="field"
                  value={map[f.key] ?? ''}
                  onChange={(e) =>
                    setMap((m) => {
                      const next = { ...m };
                      if (e.target.value === '') delete next[f.key];
                      else next[f.key] = Number(e.target.value);
                      return next;
                    })
                  }
                >
                  <option value="">{f.required ? 'choose a column' : 'none'}</option>
                  {table[0]!.map((h, i) => (
                    <option key={i} value={i} className="keep-case">
                      {h || `column ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>

          {missing.length > 0 ? (
            <p className="notice">choose the column for {missing.join(' and ')}.</p>
          ) : (
            <>
              <div className="-mx-2 overflow-x-auto px-2">
                <table className="w-full min-w-[420px] text-left text-[15px]">
                  <caption className="label mb-2 text-left">first rows, as they will be added</caption>
                  <thead className="label">
                    <tr className="border-b border-line">
                      {fields.map((f) => (
                        <th key={f.key} className="py-2 pr-4 font-medium">
                          {f.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.slice(1, 6).map((r, i) => (
                      <tr key={i} className="border-b border-line">
                        {fields.map((f) => (
                          <td key={f.key} className="keep-case max-w-[16rem] truncate py-2 pr-4">
                            {map[f.key] != null ? r[map[f.key]!] : ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {parsed.bad.length > 0 && (
                <details className="rounded-lg bg-warn p-4 text-ink">
                  <summary className="cursor-pointer font-semibold">
                    {parsed.bad.length} {parsed.bad.length === 1 ? 'row' : 'rows'} will be skipped. see why
                  </summary>
                  <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-[15px]">
                    {parsed.bad.slice(0, 200).map((b) => (
                      <li key={b.line}>
                        line {b.line}: {b.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              <Button variant="solid" disabled={busy || parsed.ok.length === 0} onClick={() => void submit()}>
                {busy ? 'importing…' : `import ${plural(parsed.ok.length)}`}
              </Button>
            </>
          )}
        </div>
      )}

      <ErrorText>{error}</ErrorText>
    </div>
  );
}
