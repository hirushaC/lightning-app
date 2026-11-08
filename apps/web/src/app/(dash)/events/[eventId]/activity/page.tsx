'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { useEvent } from '@/lib/queries';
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

export default function ActivityPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const event = useEvent(eventId);
  const log = useQuery({
    queryKey: ['event', eventId, 'audit'],
    queryFn: () => api<{ entries: Entry[] }>(`/events/${eventId}/audit?limit=200`).then((r) => r.entries),
  });

  return (
    <Card title="activity">
      <p className="mb-4 text-xs leading-relaxed tracking-[0.06em] text-dim">
        every change organisers make to this event, newest first. times are in the event&apos;s time zone.
      </p>
      {log.data?.length === 0 && <p className="text-sm tracking-[0.08em] text-dim">nothing yet.</p>}
      <ul className="rows -mt-2 !border-t-0">
        {log.data?.map((e) => (
          <li key={e.id} className="py-3">
            <div className="text-[16px]">
              <span className="keep-case font-medium">{e.actor}</span> {LABELS[e.action] ?? e.action.toLowerCase()}
              {e.targetName && <span className="keep-case"> · {e.targetName}</span>}
            </div>
            <div className="text-xs tracking-[0.12em] text-dim">{fmtDateTime(e.at, event.data?.timezone)}</div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
