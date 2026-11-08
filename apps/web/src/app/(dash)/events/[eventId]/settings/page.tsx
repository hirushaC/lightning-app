'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { EventDto, UserDto } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { keys, useEvent } from '@/lib/queries';
import { Button, Card, ErrorText, Input } from '@/components/ui';
import { EventForm, type EventFormValues } from '@/components/event-form';

export default function SettingsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const event = useEvent(eventId);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(values: EventFormValues) {
    setError(null);
    setSaved(false);
    try {
      const { event: updated } = await api<{ event: EventDto }>(`/events/${eventId}`, { method: 'PATCH', body: values });
      qc.setQueryData(keys.event(eventId), updated);
      await qc.invalidateQueries({ queryKey: keys.events });
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove() {
    if (!confirm('Delete this event and all its participants, check-ins and clans? This cannot be undone.')) return;
    await api(`/events/${eventId}`, { method: 'DELETE' });
    await qc.invalidateQueries({ queryKey: keys.events });
    router.replace('/events');
  }

  return (
    <div className="space-y-10">
      <Card title="event">
        {event.data && <EventForm key={event.data.updatedAt} event={event.data} submitLabel="save changes" onSubmit={save} />}
        <div className="mt-3 space-y-2">
          <ErrorText>{error}</ErrorText>
          {saved && <p className="notice">saved.</p>}
        </div>
      </Card>
      <Organizers eventId={eventId} />
      <PurgeCard eventId={eventId} />
      <Card title="danger zone">
        <Button variant="danger" onClick={remove}>
          delete event
        </Button>
      </Card>
    </div>
  );
}

function PurgeCard({ eventId }: { eventId: string }) {
  const qc = useQueryClient();
  const event = useEvent(eventId);
  const [typed, setTyped] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const closed = event.data?.status === 'closed';

  async function purge() {
    setMessage(null);
    try {
      const r = await api<{ anonymised: number }>(`/events/${eventId}/purge-personal-data`, { method: 'POST', body: { confirm: true } });
      setMessage(`done. ${r.anonymised} people anonymised and location data erased.`);
      setTyped('');
      await qc.invalidateQueries({ queryKey: ['event', eventId] });
    } catch (err) {
      setMessage(errorMessage(err));
    }
  }

  return (
    <Card title="delete personal data">
      <p className="mb-4 text-sm leading-relaxed tracking-[0.06em] text-dim">
        after the event, anonymise everyone registered for it and erase all location data. names, emails and phone numbers cannot be
        recovered. attendance totals stay. the event must be closed first (set its status to closed).
      </p>
      <div className="space-y-4">
        <Input
          aria-label="type the event name to confirm"
          className="keep-case"
          placeholder={event.data ? `type "${event.data.name}" to confirm` : ''}
          value={typed}
          disabled={!closed}
          onChange={(e) => setTyped(e.target.value)}
        />
        <Button variant="danger" disabled={!closed || typed !== event.data?.name} onClick={purge}>
          delete personal data
        </Button>
        {!closed && <p className="text-xs tracking-[0.08em] text-dim">available once the event status is closed.</p>}
        {message && <p className="notice">{message}</p>}
      </div>
    </Card>
  );
}

function Organizers({ eventId }: { eventId: string }) {
  const qc = useQueryClient();
  const key = ['event', eventId, 'organizers'];
  const list = useQuery({ queryKey: key, queryFn: () => api<{ organizers: UserDto[] }>(`/events/${eventId}/organizers`).then((r) => r.organizers) });
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: key });
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <Card title="organisers">
      <ul className="rows mb-5 text-sm">
        {list.data?.map((o) => (
          <li key={o.id} className="flex items-center justify-between gap-3 py-2">
            <span>
              <span className="keep-case">{o.email}</span> <span className="text-dim">({o.role})</span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => run(() => api(`/events/${eventId}/organizers/${o.id}`, { method: 'DELETE' }))}>
              remove
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => api(`/events/${eventId}/organizers`, { method: 'POST', body: { email } })).then(() => setEmail(''));
        }}
      >
        <Input type="email" required placeholder="organiser@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button type="submit">
          add
        </Button>
      </form>
      <p className="mt-3 text-xs tracking-[0.06em] text-dim">they need an existing organiser account.</p>
      <div className="mt-2">
        <ErrorText>{error}</ErrorText>
      </div>
    </Card>
  );
}
