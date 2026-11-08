'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ClanDto } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { useClans } from '@/lib/queries';
import { Button, Card, ErrorText, Field, Input } from '@/components/ui';

const PALETTE = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#14b8a6', '#ec4899'];

export default function ClansPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const qc = useQueryClient();
  const clans = useClans(eventId);
  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE[0]!);
  const [capacity, setCapacity] = useState('');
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

  async function add(e: React.FormEvent) {
    e.preventDefault();
    await run(() =>
      api(`/events/${eventId}/clans`, {
        method: 'POST',
        body: { name, color, capacity: capacity ? Number(capacity) : null, sortOrder: clans.data?.length ?? 0 },
      }),
    );
    setName('');
    setCapacity('');
    setColor(PALETTE[((clans.data?.length ?? 0) + 1) % PALETTE.length]!);
  }

  return (
    <div className="space-y-4">
      <Card title="Add clan">
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_auto_10rem_auto] sm:items-end">
          <Field label="Name">
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Colour">
            <Input type="color" className="h-10 w-16 p-1" value={color} onChange={(e) => setColor(e.target.value)} />
          </Field>
          <Field label="Capacity">
            <Input type="number" min={1} placeholder="Unlimited" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          </Field>
          <Button type="submit">Add</Button>
        </form>
        <p className="mt-3 text-xs text-slate-500">
          Clans are assigned by the server when a participant checks in. With the balanced strategy the next participant
          joins the smallest clan that still has space.
        </p>
      </Card>
      <ErrorText>{error}</ErrorText>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {clans.data?.map((c) => <ClanCard key={c.id} clan={c} eventId={eventId} run={run} />)}
      </div>
    </div>
  );
}

function ClanCard({ clan, eventId, run }: { clan: ClanDto; eventId: string; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [capacity, setCapacity] = useState(clan.capacity?.toString() ?? '');
  const path = `/events/${eventId}/clans/${clan.id}`;
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Colour"
            className="size-6 cursor-pointer rounded"
            defaultValue={clan.color}
            onBlur={(e) => e.target.value !== clan.color && run(() => api(path, { method: 'PATCH', body: { color: e.target.value } }))}
          />
          <span className="font-semibold">{clan.name}</span>
        </div>
        <span className="text-sm tabular-nums text-slate-500">
          {clan.memberCount} member{clan.memberCount === 1 ? '' : 's'}
        </span>
      </div>
      <div className="mt-3 flex items-end gap-2">
        <Field label="Capacity">
          <Input type="number" min={1} placeholder="Unlimited" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        </Field>
        <Button
          variant="secondary"
          onClick={() => run(() => api(path, { method: 'PATCH', body: { capacity: capacity ? Number(capacity) : null } }))}
        >
          Save
        </Button>
        <Button
          variant="danger"
          onClick={() =>
            confirm(`Delete ${clan.name}? Its ${clan.memberCount} members will become unassigned.`) &&
            run(() => api(path, { method: 'DELETE' }))
          }
        >
          Delete
        </Button>
      </div>
    </Card>
  );
}
