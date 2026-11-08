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
    <div className="space-y-4">
      <Card title="Event configuration">
        {event.data && <EventForm key={event.data.updatedAt} event={event.data} submitLabel="Save changes" onSubmit={save} />}
        <div className="mt-3 space-y-2">
          <ErrorText>{error}</ErrorText>
          {saved && <p className="text-sm text-emerald-600">Saved.</p>}
        </div>
      </Card>
      <Organizers eventId={eventId} />
      <Card title="Danger zone">
        <Button variant="danger" onClick={remove}>
          Delete event
        </Button>
      </Card>
    </div>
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
    <Card title="Organizers">
      <ul className="mb-3 divide-y divide-slate-100 text-sm dark:divide-slate-800">
        {list.data?.map((o) => (
          <li key={o.id} className="flex items-center justify-between py-2">
            <span>
              {o.email} <span className="text-slate-500">({o.role})</span>
            </span>
            <Button variant="ghost" onClick={() => run(() => api(`/events/${eventId}/organizers/${o.id}`, { method: 'DELETE' }))}>
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => api(`/events/${eventId}/organizers`, { method: 'POST', body: { email } })).then(() => setEmail(''));
        }}
      >
        <Input type="email" required placeholder="organizer@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button type="submit" variant="secondary">
          Add
        </Button>
      </form>
      <p className="mt-2 text-xs text-slate-500">The person needs an existing organizer account.</p>
      <div className="mt-2">
        <ErrorText>{error}</ErrorText>
      </div>
    </Card>
  );
}
