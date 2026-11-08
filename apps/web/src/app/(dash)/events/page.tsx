'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { EventDto } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { keys, useEvents } from '@/lib/queries';
import { Badge, Button, Card, ErrorText } from '@/components/ui';
import { EventForm, type EventFormValues } from '@/components/event-form';

const STATUS_COLOR = { draft: '#64748b', active: '#16a34a', closed: '#b45309' } as const;

export default function EventsPage() {
  const events = useEvents();
  const qc = useQueryClient();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(values: EventFormValues) {
    setError(null);
    try {
      const { event } = await api<{ event: EventDto }>('/events', { method: 'POST', body: values });
      await qc.invalidateQueries({ queryKey: keys.events });
      router.push(`/events/${event.id}/settings`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Events</h1>
        <Button onClick={() => setCreating((v) => !v)}>{creating ? 'Cancel' : 'New event'}</Button>
      </div>

      {creating && (
        <Card title="Create event">
          <EventForm submitLabel="Create event" onSubmit={create} />
          <div className="mt-3">
            <ErrorText>{error}</ErrorText>
          </div>
        </Card>
      )}

      {events.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
      {events.data?.length === 0 && !creating && <p className="text-sm text-slate-500">No events yet. Create one to get started.</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {events.data?.map((e) => (
          <Link key={e.id} href={`/events/${e.id}`} className="block">
            <Card className="h-full transition hover:border-indigo-400">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{e.name}</h2>
                <Badge color={STATUS_COLOR[e.status]}>{e.status}</Badge>
              </div>
              <p className="mt-1 text-sm text-slate-500">{e.venueName ?? `${e.latitude.toFixed(5)}, ${e.longitude.toFixed(5)}`}</p>
              <p className="mt-3 text-xs text-slate-500">
                Check-in {fmtDateTime(e.checkinOpensAt, e.timezone)} to {fmtDateTime(e.checkinClosesAt, e.timezone)}
              </p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
