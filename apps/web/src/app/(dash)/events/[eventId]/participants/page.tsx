'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssignmentHistoryDto, ParticipantDto } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { useClans, useEvent, useParticipants } from '@/lib/queries';
import { Badge, Button, ErrorText, Field, Input, Select } from '@/components/ui';

const FLAG_LABEL: Record<string, string> = {
  web: 'checked in from a browser',
  same_coords: 'same exact spot as someone else',
  exact_venue: 'exactly on the venue point',
  accuracy_zero: 'reported zero accuracy',
  impossible_speed: 'moved impossibly fast since the last attempt',
};

export default function ParticipantsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [clanId, setClanId] = useState('');
  const event = useEvent(eventId);
  const clans = useClans(eventId);
  const list = useParticipants(eventId, { q, status, clanId });
  const [selected, setSelected] = useState<ParticipantDto | null>(null);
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

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem_12rem_auto] sm:items-end">
        <Input placeholder="search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="status">
          <option value="">everyone</option>
          <option value="checked_in">checked in</option>
          <option value="not_checked_in">not checked in</option>
        </Select>
        <Select value={clanId} onChange={(e) => setClanId(e.target.value)} aria-label="clan">
          <option value="">all clans</option>
          {clans.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Button variant={adding ? 'ghost' : 'primary'} onClick={() => setAdding((v) => !v)}>
          {adding ? 'close' : 'add'}
        </Button>
      </div>
      {adding && <AddParticipant eventId={eventId} onDone={() => (setAdding(false), void refresh())} />}

      <ErrorText>{error}</ErrorText>

      <div>
        <h2 className="heading mb-4 text-sm">{list.data?.length ?? 0} participants</h2>
        <ul className="rows">
          {list.data?.map((p) => (
            <li key={p.id} className="strip flex flex-col gap-3 px-1 py-4 sm:flex-row sm:items-center sm:justify-between">
              <button className="min-w-0 text-left" onClick={() => setSelected(p)}>
                <span className="keep-case block truncate text-[19px] font-medium tracking-[0.04em]">{p.fullName}</span>
                <span className="block truncate text-sm tracking-[0.04em] text-dim">
                  <span className="keep-case">{p.email}</span>
                  {p.source === 'manual' ? ' · added manually' : ''}
                </span>
              </button>
              <div className="flex flex-wrap items-center gap-3">
                {p.checkIn ? (
                  <Badge on>
                    in {fmtDateTime(p.checkIn.checkedInAt, event.data?.timezone)}
                    {p.checkIn.distanceM != null ? ` · ${p.checkIn.distanceM.toFixed(1)} m` : ''}
                  </Badge>
                ) : (
                  <Badge>not here yet</Badge>
                )}
                {p.checkIn && p.checkIn.reviewFlags.length > 0 && !p.checkIn.reviewedAt && (
                  <Button
                    size="sm"
                    variant="secondary"
                    title={p.checkIn.reviewFlags.map((f) => FLAG_LABEL[f] ?? f).join(', ')}
                    onClick={() => run(() => api(`/events/${eventId}/participants/${p.id}/check-in/review`, { method: 'POST' }))}
                  >
                    review · mark ok
                  </Button>
                )}
                <Select
                  aria-label="clan"
                  className="!w-36 !py-1.5 text-sm"
                  value={p.clan?.id ?? ''}
                  onChange={(e) =>
                    run(() =>
                      api(`/events/${eventId}/participants/${p.id}/clan`, {
                        method: 'PUT',
                        body: { clanId: e.target.value || null, reason: 'Changed from dashboard' },
                      }),
                    )
                  }
                >
                  <option value="">no clan</option>
                  {clans.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                {p.checkIn ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      confirm(`Undo check-in for ${p.fullName}?`) &&
                      run(() => api(`/events/${eventId}/participants/${p.id}/check-in`, { method: 'DELETE' }))
                    }
                  >
                    undo
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => run(() => api(`/events/${eventId}/participants/${p.id}/check-in`, { method: 'POST' }))}>
                    check in
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {list.data?.length === 0 && <p className="heading py-12 text-center text-sm">nobody here yet</p>}
      </div>

      {selected && <ParticipantDetail eventId={eventId} participant={selected} onClose={() => setSelected(null)} onChanged={refresh} />}
    </div>
  );
}

function AddParticipant({ eventId, onDone }: { eventId: string; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(`/events/${eventId}/participants`, { method: 'POST', body: { email, fullName } });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <form onSubmit={submit} className="panel grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <span className="panel-legend">add participant</span>
      <Field label="full name">
        <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </Field>
      <Field label="email">
        <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Button type="submit">add</Button>
      <div className="sm:col-span-3">
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

function ParticipantDetail({
  eventId,
  participant,
  onClose,
  onChanged,
}: {
  eventId: string;
  participant: ParticipantDto;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { data: history } = useQuery({
    queryKey: ['event', eventId, 'history', participant.id],
    queryFn: () =>
      api<{ history: AssignmentHistoryDto[] }>(`/events/${eventId}/participants/${participant.id}/history`).then((r) => r.history),
  });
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
        className="fade-in max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[22px] border border-fg bg-bg p-6 [animation-delay:0s] [animation-duration:.3s] sm:rounded-[22px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="display keep-case text-4xl">{participant.fullName}</h2>
            <p className="keep-case mt-2 truncate text-sm text-dim">{participant.email}</p>
          </div>
          <Button variant="ghost" onClick={onClose} aria-label="close">
            ×
          </Button>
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
              <span className="text-dim">{fmtDateTime(h.createdAt)}</span>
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
          <Button variant="danger" onClick={remove}>
            remove participant
          </Button>
        </div>
      </div>
    </div>
  );
}
