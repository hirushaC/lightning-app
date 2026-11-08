'use client';

import { useParams } from 'next/navigation';
import { fmtTime } from '@/lib/format';
import { useAttempts, useEvent, useStats } from '@/lib/queries';
import { Badge, Card, Stat } from '@/components/ui';

const OUTCOME_LABEL: Record<string, string> = {
  checked_in: 'Checked in',
  already_checked_in: 'Already in',
  too_far: 'Too far',
  accuracy_too_low: 'Low accuracy',
  stale_location: 'Stale fix',
  mock_location: 'Mock location',
  event_not_open: 'Not open',
  not_registered: 'Not registered',
};

export default function AttendancePage() {
  const { eventId } = useParams<{ eventId: string }>();
  const event = useEvent(eventId);
  const stats = useStats(eventId);
  const attempts = useAttempts(eventId);
  const s = stats.data;
  const pct = s && s.registered ? Math.round((s.checkedIn / s.registered) * 100) : 0;
  const maxClan = Math.max(1, ...(s?.clans.map((c) => c.capacity ?? c.memberCount) ?? [1]));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Registered" value={s?.registered ?? '…'} />
        <Stat label="Checked in" value={s?.checkedIn ?? '…'} sub={`${pct}% of registered`} />
        <Stat label="Not yet arrived" value={s ? s.registered - s.checkedIn : '…'} />
        <Stat label="Checked in, no clan" value={s?.unassigned ?? '…'} sub={s?.unassigned ? 'Add clans or raise capacity' : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Clans">
          {s?.clans.length === 0 && <p className="text-sm text-slate-500">No clans configured.</p>}
          <ul className="space-y-3">
            {s?.clans.map((c) => (
              <li key={c.id}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium" style={{ color: c.color }}>
                    {c.name}
                  </span>
                  <span className="tabular-nums text-slate-500">
                    {c.memberCount}
                    {c.capacity ? ` / ${c.capacity}` : ''}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-full rounded-full" style={{ width: `${(c.memberCount / maxClan) * 100}%`, background: c.color }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Latest check-ins">
          {s?.recent.length === 0 && <p className="text-sm text-slate-500">No check-ins yet.</p>}
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {s?.recent.map((r) => (
              <li key={r.participantId} className="flex items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-medium">{r.fullName}</div>
                  <div className="text-xs text-slate-500">
                    {fmtTime(r.checkedInAt)} · {r.method === 'organizer' ? 'manual' : 'proximity'}
                  </div>
                </div>
                {r.clan ? <Badge color={r.clan.color}>{r.clan.name}</Badge> : <Badge>No clan</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card
        title="Proximity attempts"
        actions={
          <span className="text-xs text-slate-500">
            Radius {event.data?.checkinRadiusM ?? '…'} m · max accuracy {event.data?.maxAccuracyM ?? '…'} m
          </span>
        }
      >
        <p className="mb-2 text-xs text-slate-500">
          Every location sent by the app, including rejected ones. Use this to tune the radius and to verify background
          behaviour on real devices.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="py-1 pr-3">Time</th>
                <th className="py-1 pr-3">Participant</th>
                <th className="py-1 pr-3">Outcome</th>
                <th className="py-1 pr-3">Trigger</th>
                <th className="py-1 pr-3">Platform</th>
                <th className="py-1 pr-3 text-right">Distance</th>
                <th className="py-1 text-right">Accuracy</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {attempts.data?.map((a) => (
                <tr key={a.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-1 pr-3 whitespace-nowrap">{fmtTime(a.createdAt)}</td>
                  <td className="py-1 pr-3">{a.participantName ?? 'Unknown'}</td>
                  <td className="py-1 pr-3">{OUTCOME_LABEL[a.outcome] ?? a.outcome}</td>
                  <td className="py-1 pr-3">{a.trigger}</td>
                  <td className="py-1 pr-3">{a.platform ?? ''}</td>
                  <td className="py-1 pr-3 text-right">{a.distanceM == null ? '' : `${a.distanceM.toFixed(1)} m`}</td>
                  <td className="py-1 text-right">{a.accuracyM == null ? '' : `${a.accuracyM.toFixed(0)} m`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
