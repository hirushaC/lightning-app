'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { emitStrike } from '@/components/lightning';
import { api } from './api';

export type LiveState = 'connecting' | 'live' | 'offline';

const POLL_MS = 4_000;

interface VersionResponse {
  version: number;
  checkedIn?: number;
}

/**
 * Watches a cheap change counter and calls `onChange` only when it moves. No connection is held
 * open per viewer, so dozens of tabs cost a few tiny requests per second in total. Polling pauses
 * while the tab is hidden and catches up the moment it is shown again.
 */
function useVersionPoll(path: string, onChange: (next: VersionResponse, prev: VersionResponse) => void): LiveState {
  const [state, setState] = useState<LiveState>('connecting');

  useEffect(() => {
    let last: VersionResponse | null = null;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const tick = async () => {
      if (stopped) return;
      if (document.visibilityState === 'visible') {
        try {
          const next = await api<VersionResponse>(path);
          failures = 0;
          setState('live');
          if (last && next.version !== last.version) onChange(next, last);
          last = next;
        } catch {
          if (++failures >= 2) setState('offline');
        }
      }
      // A little jitter keeps many open tabs from hitting the server in lockstep.
      timer = setTimeout(tick, POLL_MS + Math.random() * 1_000);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        clearTimeout(timer);
        void tick();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  return state;
}

/** Organiser dashboard: refetch the event's data when anything about it changes. */
export function useLiveEvent(eventId: string): LiveState {
  const qc = useQueryClient();
  return useVersionPoll(`/events/${eventId}/version`, (next, prev) => {
    if ((next.checkedIn ?? 0) > (prev.checkedIn ?? 0)) emitStrike({ intensity: 0.9 });
    void qc.invalidateQueries({ queryKey: ['event', eventId] });
  });
}

/** Runner page: pick up a check-in or clan change made by an organiser. */
export function useLiveRegistration(eventId: string): LiveState {
  const qc = useQueryClient();
  return useVersionPoll(`/me/events/${eventId}/version`, () => {
    void qc.invalidateQueries({ queryKey: ['me'] });
  });
}
