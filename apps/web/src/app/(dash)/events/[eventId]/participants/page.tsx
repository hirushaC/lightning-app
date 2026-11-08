'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssignmentHistoryDto, ParticipantDto } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { useClans, useEvent, useParticipants } from '@/lib/queries';
import { Badge, Button, Card, ErrorText, Field, Input, Select } from '@/components/ui';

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
    <div className="space-y-4">
      <Card>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-48">
            <option value="">All participants</option>
            <option value="checked_in">Checked in</option>
            <option value="not_checked_in">Not checked in</option>
          </Select>
          <Select value={clanId} onChange={(e) => setClanId(e.target.value)} className="sm:w-48">
            <option value="">All clans</option>
            {clans.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Button variant="secondary" onClick={() => setAdding((v) => !v)}>
            {adding ? 'Close' : 'Add'}
          </Button>
        </div>
        {adding && <AddParticipant eventId={eventId} onDone={() => (setAdding(false), void refresh())} />}
      </Card>

      <ErrorText>{error}</ErrorText>

      <Card title={`${list.data?.length ?? 0} participants`}>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {list.data?.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <button className="min-w-0 text-left" onClick={() => setSelected(p)}>
                <div className="truncate font-medium">{p.fullName}</div>
                <div className="truncate text-xs text-slate-500">
                  {p.email}
                  {p.source === 'manual' ? ' · added manually' : ''}
                </div>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                {p.checkIn ? (
                  <Badge color="#16a34a">
                    In {fmtDateTime(p.checkIn.checkedInAt, event.data?.timezone)}
                    {p.checkIn.distanceM != null ? ` · ${p.checkIn.distanceM.toFixed(1)} m` : ''}
                  </Badge>
                ) : (
                  <Badge>Not checked in</Badge>
                )}
                <Select
                  aria-label="Clan"
                  className="w-36 py-1"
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
                  <option value="">No clan</option>
                  {clans.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                {p.checkIn ? (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      confirm(`Undo check-in for ${p.fullName}?`) &&
                      run(() => api(`/events/${eventId}/participants/${p.id}/check-in`, { method: 'DELETE' }))
                    }
                  >
                    Undo
                  </Button>
                ) : (
                  <Button onClick={() => run(() => api(`/events/${eventId}/participants/${p.id}/check-in`, { method: 'POST' }))}>
                    Check in
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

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
    <form onSubmit={submit} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Field label="Full name">
        <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </Field>
      <Field label="Email">
        <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Button type="submit">Add participant</Button>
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
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold">{participant.fullName}</h2>
            <p className="text-sm text-slate-500">{participant.email}</p>
          </div>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
        <h3 className="mt-4 text-sm font-semibold">Form responses</h3>
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {Object.entries(participant.formData).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-slate-500">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
          {Object.keys(participant.formData).length === 0 && <dd className="col-span-2 text-slate-500">None (added manually)</dd>}
        </dl>
        <h3 className="mt-4 text-sm font-semibold">Clan history</h3>
        <ul className="mt-1 space-y-1 text-sm">
          {history?.length === 0 && <li className="text-slate-500">No assignments yet.</li>}
          {history?.map((h) => (
            <li key={h.id}>
              {fmtDateTime(h.createdAt)}: {h.fromClan?.name ?? 'none'} → <strong>{h.toClan?.name ?? 'none'}</strong> ({h.method}
              {h.actorEmail ? ` by ${h.actorEmail}` : ''}){h.reason ? `, ${h.reason}` : ''}
            </li>
          ))}
        </ul>
        <div className="mt-6">
          <Button variant="danger" onClick={remove}>
            Remove participant
          </Button>
        </div>
      </div>
    </div>
  );
}
