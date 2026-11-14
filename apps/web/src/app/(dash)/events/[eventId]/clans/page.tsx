'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ClanDto } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { useClans } from '@/lib/queries';
import { Button, Card, ErrorText, Field, Input } from '@/components/ui';

const PALETTE = ['#1b46c2', '#fdfcf8', '#091843', '#f2b705', '#2fbf71', '#ff7a1a', '#a855f7', '#14b8a6'];
const NAMES: Record<string, string> = {
  '#1b46c2': 'blue', '#fdfcf8': 'cream', '#091843': 'navy', '#f2b705': 'yellow',
  '#2fbf71': 'green', '#ff7a1a': 'orange', '#a855f7': 'purple', '#14b8a6': 'teal',
};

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
    <div className="space-y-10">
      <Card title="new clan">
        <form onSubmit={add} className="grid gap-4 lg:grid-cols-[1fr_auto_10rem_auto] lg:items-end">
          <Field label="name">
            <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="titans" />
          </Field>
          <fieldset className="space-y-1">
            <legend className="label">colour</legend>
            <div className="flex flex-wrap gap-2 py-1">
              {PALETTE.map((c) => (
                <label key={c} className="relative grid size-11 cursor-pointer place-items-center">
                  <input type="radio" name="clan-colour" value={c} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" />
                  <span
                    className="size-8 rounded-full border-2 border-fg outline-offset-2 peer-checked:outline peer-checked:outline-2 peer-checked:outline-fg peer-focus-visible:outline peer-focus-visible:outline-2"
                    style={{ background: c }}
                  />
                  <span className="sr-only">{NAMES[c]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="capacity">
            <Input type="number" min={1} placeholder="unlimited" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          </Field>
          <Button type="submit" variant="solid">add clan</Button>
        </form>
        <p className="mt-5 text-sm leading-relaxed tracking-[0.04em] text-dim">
          runners get a clan automatically when they check in. each new arrival joins the smallest clan that still has
          room, so clans stay even.
        </p>
      </Card>
      <ErrorText>{error}</ErrorText>
      <ul className="rows">
        {clans.data?.map((c) => <ClanRow key={c.id} clan={c} eventId={eventId} run={run} />)}
      </ul>
      {clans.data?.length === 0 && <p className="heading py-10 text-center text-sm">no clans yet</p>}
    </div>
  );
}

function ClanRow({ clan, eventId, run }: { clan: ClanDto; eventId: string; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [capacity, setCapacity] = useState(clan.capacity?.toString() ?? '');
  const path = `/events/${eventId}/clans/${clan.id}`;
  return (
    <li className="strip grid gap-4 px-1 py-5 sm:grid-cols-[1fr_auto] sm:items-center">
      <div className="flex items-center gap-4">
        <label className="relative size-11 shrink-0 cursor-pointer rounded-full border-2 border-fg" style={{ background: clan.color }}>
          <span className="sr-only">colour</span>
          <input
            type="color"
            className="absolute inset-0 cursor-pointer opacity-0"
            defaultValue={clan.color}
            onBlur={(e) => e.target.value !== clan.color && run(() => api(path, { method: 'PATCH', body: { color: e.target.value } }))}
          />
        </label>
        <div>
          <div className="keep-case text-[26px] font-medium leading-tight tracking-[0.04em]">{clan.name}</div>
          <div className="text-sm tabular-nums tracking-[0.04em] text-dim">
            {clan.memberCount} member{clan.memberCount === 1 ? '' : 's'}
            {clan.capacity ? ` of ${clan.capacity}` : ''}
          </div>
        </div>
      </div>
      <div className="flex items-end gap-3">
        <Input
          aria-label="capacity"
          type="number"
          min={1}
          placeholder="unlimited"
          className="!w-28"
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
        />
        <Button size="sm" variant="secondary" onClick={() => run(() => api(path, { method: 'PATCH', body: { capacity: capacity ? Number(capacity) : null } }))}>
          save
        </Button>
        <Button
          size="sm"
          variant="danger"
          onClick={() =>
            confirm(`Delete ${clan.name}? Its ${clan.memberCount} members will become unassigned.`) &&
            run(() => api(path, { method: 'DELETE' }))
          }
        >
          delete
        </Button>
      </div>
    </li>
  );
}
