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
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="display text-[clamp(56px,13vw,128px)]">events</h1>
        <Button variant={creating ? 'ghost' : 'primary'} onClick={() => setCreating((v) => !v)}>
          {creating ? 'cancel' : 'new event'}
        </Button>
      </div>

      {creating && (
        <Card title="new event">
          <EventForm submitLabel="create event" onSubmit={create} />
          <div className="mt-4">
            <ErrorText>{error}</ErrorText>
          </div>
        </Card>
      )}

      {events.isLoading && <p className="heading text-center text-sm">loading</p>}
      {events.data?.length === 0 && !creating && (
        <p className="heading py-16 text-center text-sm">no events yet. create one to get started.</p>
      )}

      {!!events.data?.length && (
        <ul className="rows">
          {events.data.map((e) => (
            <li key={e.id} className="strip">
              <Link href={`/events/${e.id}`} className="grid grid-cols-[1fr_auto] items-center gap-6 px-1 py-5">
                <span className="min-w-0">
                  <span className="keep-case block truncate text-[22px] font-medium tracking-[0.05em]">{e.name}</span>
                  <span className="mt-1 block truncate text-sm tracking-[0.04em] text-dim">
                    {e.venueName ?? `${e.latitude.toFixed(5)}, ${e.longitude.toFixed(5)}`} · {fmtDateTime(e.checkinOpensAt, e.timezone)}
                  </span>
                </span>
                <Badge on={e.status === 'active'}>{e.status}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
