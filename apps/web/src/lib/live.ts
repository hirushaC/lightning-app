'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { LiveEventMessage } from '@lightning/shared';
import { emitStrike } from '@/components/lightning';
import { keys } from './queries';

export type LiveState = 'connecting' | 'live' | 'polling';

/**
 * Subscribes to the event's Server-Sent Events stream and refetches affected queries.
 * If the stream is unavailable the dashboard keeps working on the polling fallback.
 */
export function useLiveEvent(eventId: string): LiveState {
  const qc = useQueryClient();
  const [state, setState] = useState<LiveState>('connecting');

  useEffect(() => {
    const source = new EventSource(`/api/v1/events/${eventId}/stream`);
    source.addEventListener('ready', () => setState('live'));
    source.onerror = () => setState('polling');
    source.onmessage = (e) => {
      const msg = JSON.parse(e.data) as LiveEventMessage;
      setState('live');
      switch (msg.type) {
        case 'sheet_status':
          void qc.invalidateQueries({ queryKey: keys.sheets(eventId) });
          break;
        case 'event_changed':
          void qc.invalidateQueries({ queryKey: keys.event(eventId) });
          break;
        case 'check_in':
          emitStrike({ intensity: 0.9 });
          void qc.invalidateQueries({ queryKey: ['event', eventId] });
          break;
        default:
          void qc.invalidateQueries({ queryKey: ['event', eventId] });
      }
    };
    return () => source.close();
  }, [eventId, qc]);

  return state;
}
