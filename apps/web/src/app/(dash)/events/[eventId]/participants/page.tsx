'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IMPORT_MAX_ROWS, type AssignmentHistoryDto, type ClanDto, type ImportResultDto, type ParticipantDto, type ParticipantImportInput } from '@lightning/shared';
import { EMAIL_RE } from '@/lib/csv';
import { CsvImport, type ImportField } from '@/components/csv-import';
import { api, errorMessage } from '@/lib/api';
import { fmtClock, fmtDateTime } from '@/lib/format';
import { useClans, useEvent, useParticipants } from '@/lib/queries';
import { Badge, Button, ErrorText, Field, Input, Select } from '@/components/ui';

const FLAG_LABEL: Record<string, string> = {
  web: 'checked in from a browser',
  same_coords: 'same exact spot as someone else',
  exact_venue: 'exactly on the venue point',
  accuracy_zero: 'reported zero accuracy',
  impossible_speed: 'moved impossibly fast since the last attempt',
};

const setClan = (eventId: string, participantId: string, clanId: string) =>
  api(`/events/${eventId}/participants/${participantId}/clan`, {
    method: 'PUT',
    body: { clanId: clanId || null, reason: 'Changed from dashboard' },
  });

export default function ParticipantsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [clanId, setClanId] = useState('');
  const event = useEvent(eventId);
  const clans = useClans(eventId);
  const list = useParticipants(eventId, { q, status, clanId });
  // Keep the id, not the row: the open sheet then reflects changes made from inside it.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = list.data?.find((p) => p.id === selectedId) ?? null;
  const tz = event.data?.timezone;
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: ['event', eventId] });

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const undo = (p: ParticipantDto) =>
    confirm(`Undo check-in for ${p.fullName}?`) && run(() => api(`/events/${eventId}/participants/${p.id}/check-in`, { method: 'DELETE' }));

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-[1fr_12rem_12rem_auto] sm:items-end">
        <Input className="col-span-2 sm:col-span-1" type="search" aria-label="search name or email" placeholder="search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="status">
          <option value="">everyone</option>
          <option value="checked_in">checked in</option>
          <option value="not_checked_in">not here yet</option>
        </Select>
        <Select value={clanId} onChange={(e) => setClanId(e.target.value)} aria-label="clan">
          <option value="">all clans</option>
          {clans.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Button className="col-span-2 sm:col-span-1" variant={adding ? 'ghost' : 'secondary'} onClick={() => setAdding((v) => !v)}>
          {adding ? 'close' : 'add runners'}
        </Button>
      </div>
      {adding && <AddRunners eventId={eventId} onDone={() => void refresh()} />}

      <ErrorText>{error}</ErrorText>

      <div>
        <h2 className="heading mb-4 text-sm">{list.data?.length ?? 0} participants</h2>
        <ul className="rows">
          {list.data?.map((p) => {
            const flagged = !!p.checkIn && p.checkIn.reviewFlags.length > 0 && !p.checkIn.reviewedAt;
            return (
              <li key={p.id} className="strip flex items-center gap-3 px-1 py-3">
                {/* The name opens the runner's sheet: clan, undo, review and form answers live there. */}
                <button className="min-h-11 min-w-0 flex-1 text-left" onClick={() => setSelectedId(p.id)}>
                  <span className="keep-case block truncate text-[18px] font-medium">{p.fullName}</span>
                  <span className="block truncate text-sm text-dim">
                    {p.checkIn ? (
                      <>
                        <span aria-hidden>✓ </span>in {fmtClock(p.checkIn.checkedInAt, tz)}
                        {p.clan ? <span className="keep-case"> · {p.clan.name}</span> : ''}
                        {p.checkIn.distanceM != null ? ` · ${Math.round(p.checkIn.distanceM)} m` : ''}
                      </>
                    ) : (
                      <span className="keep-case">{p.email}</span>
                    )}
                  </span>
                </button>
                {flagged && (
                  <button className="pill pill-warn min-h-11" onClick={() => setSelectedId(p.id)}>
                    <span aria-hidden>!</span> needs review
                  </button>
                )}
                <Select
                  aria-label={`clan for ${p.fullName}`}
                  className="!hidden !w-36 !py-1.5 text-sm md:!block"
                  value={p.clan?.id ?? ''}
                  onChange={(e) => run(() => setClan(eventId, p.id, e.target.value))}
                >
                  <option value="">no clan</option>
                  {clans.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                {p.checkIn ? (
                  <Button size="sm" variant="ghost" className="!hidden md:!inline-flex" onClick={() => undo(p)}>
                    undo
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => run(() => api(`/events/${eventId}/participants/${p.id}/check-in`, { method: 'POST' }))}>
                    check in
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        {list.data?.length === 0 && <p className="heading py-12 text-center text-sm">nobody here yet</p>}
      </div>

      {selected && (
        <ParticipantDetail
          eventId={eventId}
          participant={selected}
          clans={clans.data ?? []}
          tz={tz}
          run={run}
          undo={undo}
          onClose={() => setSelectedId(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}

type RunnerImportRow = ParticipantImportInput['rows'][number];

const RUNNER_FIELDS: ImportField[] = [
  { key: 'email', label: 'email', required: true, guess: /e ?mail/ },
  { key: 'fullName', label: 'full name', guess: /^(full )?name$|full name|your name|participant|runner name/ },
  { key: 'firstName', label: 'first name', guess: /first|given/ },
  { key: 'lastName', label: 'last name', guess: /last|surname|family/ },
  { key: 'phone', label: 'phone', guess: /phone|mobile|contact|whatsapp|tel/ },
];

function buildRunner(v: Record<string, string>, extra: Record<string, string>): { ok: RunnerImportRow } | { error: string } {
  const email = v.email!.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: email ? `"${email}" is not an email address` : 'no email' };
  // Forms often split the name in two; join them when there is no single name column.
  const fullName = (v.fullName!.trim() || `${v.firstName!.trim()} ${v.lastName!.trim()}`.trim()).slice(0, 200);
  if (!fullName) return { error: 'no name' };
  // Google Forms adds a timestamp column; it is not an answer worth keeping.
  const formData = Object.fromEntries(
    Object.entries(extra)
      .filter(([k]) => !/^timestamp$/i.test(k))
      .map(([k, val]) => [k.slice(0, 200), val.slice(0, 2000)]),
  );
  return { ok: { email, fullName, phone: v.phone!.trim().slice(0, 50) || null, formData } };
}

const RUNNER_NEEDS = [
  { text: 'email', met: (m: (k: string) => boolean) => m('email') },
  { text: 'a name (full name, or first name)', met: (m: (k: string) => boolean) => m('fullName') || m('firstName') },
];

const RUNNER_TEMPLATE = {
  name: 'lightning-runners.csv',
  rows: [
    ['email', 'full name', 'phone', 'distance'],
    ['amal@example.com', 'Amal Perera', '+94 77 123 4567', '10k'],
    ['dilani@example.com', 'Dilani Jayasinghe', '', '5k'],
  ],
};

/** Add one runner by hand, or many from a CSV export of the registration form. */
function AddRunners({ eventId, onDone }: { eventId: string; onDone: () => void }) {
  const [mode, setMode] = useState<'one' | 'csv'>('one');
  return (
    <section className="panel space-y-6">
      <h2 className="panel-legend">add runners</h2>
      <div role="tablist" aria-label="how to add" className="tabs">
        {(
          [
            ['one', 'one person'],
            ['csv', 'import a csv'],
          ] as const
        ).map(([m, label]) => (
          <button key={m} role="tab" aria-selected={mode === m} aria-current={mode === m ? 'page' : undefined} className="tab" onClick={() => setMode(m)}>
            {label}
          </button>
        ))}
      </div>
      {mode === 'one' ? (
        <AddParticipant eventId={eventId} onDone={onDone} />
      ) : (
        <CsvImport
          fields={RUNNER_FIELDS}
          build={buildRunner}
          noun="runner"
          needs={RUNNER_NEEDS}
          maxRows={IMPORT_MAX_ROWS}
          template={RUNNER_TEMPLATE}
          onImport={async (rows) => {
            const r = await api<ImportResultDto>(`/events/${eventId}/participants/import`, { method: 'POST', body: { rows } });
            onDone();
            return r;
          }}
        />
      )}
    </section>
  );
}

function AddParticipant({ eventId, onDone }: { eventId: string; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api(`/events/${eventId}/participants`, { method: 'POST', body: { email, fullName, phone: phone || null } });
      // Clear the form so the next person can be added straight away.
      setAdded(fullName);
      setEmail('');
      setFullName('');
      setPhone('');
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-[1fr_1fr_10rem_auto] sm:items-end">
      <Field label="full name">
        <Input required className="keep-case" value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </Field>
      <Field label="email">
        <Input required type="email" className="keep-case" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="phone (optional)">
        <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <Button type="submit" variant="solid">
        add
      </Button>
      <div className="sm:col-span-4">
        {added && !error && (
          <p role="status" className="keep-case text-[15px]">
            <span aria-hidden>✓ </span>added {added}. add another, or close.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

function ParticipantDetail({
  eventId,
  participant,
  clans,
  tz,
  run,
  undo,
  onClose,
  onChanged,
}: {
  eventId: string;
  participant: ParticipantDto;
  clans: ClanDto[];
  tz?: string;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  undo: (p: ParticipantDto) => unknown;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { data: history } = useQuery({
    queryKey: ['event', eventId, 'history', participant.id],
    queryFn: () =>
      api<{ history: AssignmentHistoryDto[] }>(`/events/${eventId}/participants/${participant.id}/history`).then((r) => r.history),
  });
  const checkIn = participant.checkIn;
  const flagged = !!checkIn && checkIn.reviewFlags.length > 0 && !checkIn.reviewedAt;
  async function remove() {
    if (!confirm(`Remove ${participant.fullName} from this event?`)) return;
    await api(`/events/${eventId}/participants/${participant.id}`, { method: 'DELETE' });
    onChanged();
    onClose();
  }
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-ink/55 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="sheet-in max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[22px] border border-fg bg-bg p-6 sm:rounded-[22px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="display keep-case text-4xl">{participant.fullName}</h2>
            <p className="keep-case mt-2 truncate text-sm text-dim">{participant.email}</p>
          </div>
          <Button variant="ghost" onClick={onClose}>
            close
          </Button>
        </div>
        <div className="mt-6 space-y-4">
          <p className="text-[16px]">
            {checkIn ? (
              <>
                <span aria-hidden>✓ </span>checked in {fmtDateTime(checkIn.checkedInAt, tz)}
                {checkIn.distanceM != null ? ` · ${Math.round(checkIn.distanceM)} m from the start` : ''}
              </>
            ) : (
              'not here yet'
            )}
          </p>
          {flagged && (
            <div className="rounded-lg bg-warn p-4 text-ink">
              <p className="font-semibold">needs a quick look</p>
              <ul className="mt-1 list-disc pl-5 text-[15px]">
                {checkIn!.reviewFlags.map((f) => (
                  <li key={f}>{FLAG_LABEL[f] ?? f.replace(/_/g, ' ')}</li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="btn btn-sm !border-ink !bg-ink !text-fg"
                  onClick={() => run(() => api(`/events/${eventId}/participants/${participant.id}/check-in/review`, { method: 'POST' }))}
                >
                  looks fine, keep it
                </button>
                <button className="btn btn-sm !border-ink !text-ink" onClick={() => undo(participant)}>
                  undo this check-in
                </button>
              </div>
            </div>
          )}
          <Field label="clan">
            <Select value={participant.clan?.id ?? ''} onChange={(e) => run(() => setClan(eventId, participant.id, e.target.value))}>
              <option value="">no clan</option>
              {clans.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          {checkIn ? (
            !flagged && (
              <Button variant="secondary" onClick={() => undo(participant)}>
                undo check-in
              </Button>
            )
          ) : (
            <Button variant="solid" className="w-full" onClick={() => run(() => api(`/events/${eventId}/participants/${participant.id}/check-in`, { method: 'POST' }))}>
              check in
            </Button>
          )}
        </div>
        <h3 className="label mt-8">form responses</h3>
        <dl className="rows mt-2 text-sm">
          {Object.entries(participant.formData).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-2">
              <dt className="keep-case text-dim">{k}</dt>
              <dd className="keep-case break-words">{v}</dd>
            </div>
          ))}
          {Object.keys(participant.formData).length === 0 && <div className="py-2 text-dim">none (added manually)</div>}
        </dl>
        <h3 className="label mt-8">clan history</h3>
        <ul className="rows mt-2 text-sm">
          {history?.length === 0 && <li className="py-2 text-dim">no assignments yet.</li>}
          {history?.map((h) => (
            <li key={h.id} className="py-2 leading-relaxed">
              <span className="text-dim">{fmtDateTime(h.createdAt, tz)}</span>
              <br />
              <span className="keep-case">{h.fromClan?.name ?? 'none'}</span> →{' '}
              <strong className="keep-case font-medium">{h.toClan?.name ?? 'none'}</strong>{' '}
              <span className="text-dim">
                ({h.method}
                {h.actorEmail ? ` by ${h.actorEmail}` : ''}){h.reason ? `, ${h.reason}` : ''}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-8">
          <Button variant="danger" size="sm" onClick={remove}>
            remove from this event
          </Button>
        </div>
      </div>
    </div>
  );
}
