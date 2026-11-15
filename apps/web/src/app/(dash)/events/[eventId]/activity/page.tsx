'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmtClock, fmtDateTime } from '@/lib/format';
import { useAttempts, useEvent } from '@/lib/queries';
import { Card } from '@/components/ui';

interface Entry {
  id: string;
  at: string;
  actor: string;
  action: string;
  targetName: string | null;
}

const LABELS: Record<string, string> = {
  'POST /events/:eventId/participants': 'added a participant',
  'POST /events/:eventId/participants/import': 'imported runners from a csv',
  'PATCH /events/:eventId/participants/:participantId': 'edited a participant',
  'DELETE /events/:eventId/participants/:participantId': 'deleted a participant',
  'POST /events/:eventId/participants/:participantId/check-in': 'checked someone in by hand',
  'DELETE /events/:eventId/participants/:participantId/check-in': 'undid a check-in',
  'POST /events/:eventId/participants/:participantId/check-in/review': 'marked a check-in as reviewed',
  'PUT /events/:eventId/participants/:participantId/clan': 'changed a clan',
  'POST /events/:eventId/clans': 'created a clan',
  'PATCH /events/:eventId/clans/:clanId': 'edited a clan',
  'DELETE /events/:eventId/clans/:clanId': 'deleted a clan',
  'PATCH /events/:eventId': 'changed event settings',
  'POST /events/:eventId/organizers': 'added an organiser',
  'DELETE /events/:eventId/organizers/:userId': 'removed an organiser',
  'PUT /events/:eventId/sheets': 'changed the google sheet connection',
  'DELETE /events/:eventId/sheets': 'disconnected the google sheet',
  'POST /events/:eventId/sheets/import': 'imported from the sheet',
  'POST /events/:eventId/sheets/export': 'exported to the sheet',
  'POST /events/:eventId/purge-personal-data': 'deleted the personal data',
};

const OUTCOME_LABEL: Record<string, string> = {
  checked_in: 'checked in',
  already_checked_in: 'already in',
  too_far: 'too far',
  accuracy_too_low: 'gps too vague',
  stale_location: 'old location',
  mock_location: 'fake location',
  event_not_open: 'not open',
  not_registered: 'not registered',
};

const TRIGGER_LABEL: Record<string, string> = {
  geofence: 'arriving (app)',
  background_tracking: 'app in background',
  foreground: 'app open',
  manual: 'button tap',
};

export default function ActivityPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const event = useEvent(eventId);
  const log = useQuery({
    queryKey: ['event', eventId, 'audit'],
    queryFn: () => api<{ entries: Entry[] }>(`/events/${eventId}/audit?limit=200`).then((r) => r.entries),
  });

  const attempts = useAttempts(eventId);
  const tz = event.data?.timezone;

  return (
    <div className="space-y-10">
    <Card title="activity">
      <p className="mb-4 text-sm leading-relaxed tracking-[0.04em] text-dim">
        every change organisers make to this event, newest first. times are in the event&apos;s time zone.
      </p>
      {log.data?.length === 0 && <p className="text-sm tracking-[0.04em] text-dim">nothing yet.</p>}
      <ul className="rows -mt-2 !border-t-0">
        {log.data?.map((e) => (
          <li key={e.id} className="py-3">
            <div className="text-[16px]">
              <span className="keep-case font-medium">{e.actor}</span> {LABELS[e.action] ?? e.action.toLowerCase()}
              {e.targetName && <span className="keep-case"> · {e.targetName}</span>}
            </div>
            <div className="text-sm tracking-[0.04em] text-dim">{fmtDateTime(e.at, event.data?.timezone)}</div>
          </li>
        ))}
      </ul>
    </Card>

    {/* Diagnostics for tuning the radius on real devices. Collapsed so it stays out of the way on the day. */}
    <details className="panel group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block text-[17px] font-medium">location check-in attempts</span>
          <span className="block text-sm text-dim">for testing: every location a phone sent, including the ones we turned down</span>
        </span>
        <span aria-hidden className="text-xl transition-transform group-open:rotate-45">+</span>
      </summary>
      <p className="mb-4 mt-4 text-sm leading-relaxed text-dim">
        check-in radius {event.data?.checkinRadiusM ?? '…'} m · gps must be accurate to {event.data?.maxAccuracyM ?? '…'} m or better.
      </p>
      <div className="-mx-2 overflow-x-auto px-2">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="label">
            <tr className="border-b border-line">
              <th className="py-2 pr-4 font-medium">time</th>
              <th className="py-2 pr-4 font-medium">runner</th>
              <th className="py-2 pr-4 font-medium">result</th>
              <th className="py-2 pr-4 font-medium">started by</th>
              <th className="py-2 pr-4 font-medium">device</th>
              <th className="py-2 pr-4 text-right font-medium">distance</th>
              <th className="py-2 text-right font-medium">gps accuracy</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {attempts.data?.map((a) => (
              <tr key={a.id} className="border-b border-line">
                <td className="whitespace-nowrap py-2.5 pr-4">{fmtClock(a.createdAt, tz)}</td>
                <td className="keep-case py-2.5 pr-4">{a.participantName ?? 'unknown'}</td>
                <td className="py-2.5 pr-4">{OUTCOME_LABEL[a.outcome] ?? a.outcome}</td>
                <td className="py-2.5 pr-4 text-dim">{TRIGGER_LABEL[a.trigger] ?? a.trigger.replace('_', ' ')}</td>
                <td className="py-2.5 pr-4 text-dim">{a.platform ?? ''}</td>
                <td className="py-2.5 pr-4 text-right">{a.distanceM == null ? '' : `${a.distanceM.toFixed(1)} m`}</td>
                <td className="py-2.5 text-right">{a.accuracyM == null ? '' : `±${a.accuracyM.toFixed(0)} m`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {attempts.data?.length === 0 && <p className="py-6 text-center text-sm text-dim">no attempts yet</p>}
      </div>
    </details>
    </div>
  );
}
