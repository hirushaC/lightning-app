'use client';

import { useQuery } from '@tanstack/react-query';
import type {
  CheckInAttemptDto,
  ClanDto,
  EventDto,
  EventStatsDto,
  ParticipantDto,
  SheetSyncStatusDto,
  UserDto,
} from '@lightning/shared';
import { api } from './api';

/** Slow backstop only: the version poll in lib/live.ts triggers real refetches within seconds. */
export const POLL_MS = 60_000;

export const keys = {
  me: ['me'] as const,
  events: ['events'] as const,
  event: (id: string) => ['event', id] as const,
  stats: (id: string) => ['event', id, 'stats'] as const,
  participants: (id: string, filter?: object) => ['event', id, 'participants', filter ?? {}] as const,
  clans: (id: string) => ['event', id, 'clans'] as const,
  sheets: (id: string) => ['event', id, 'sheets'] as const,
  attempts: (id: string) => ['event', id, 'attempts'] as const,
};

export const useMe = () =>
  useQuery({ queryKey: keys.me, queryFn: () => api<{ user: UserDto }>('/auth/me').then((r) => r.user), retry: false });

export const useEvents = () =>
  useQuery({ queryKey: keys.events, queryFn: () => api<{ events: EventDto[] }>('/events').then((r) => r.events) });

export const useEvent = (id: string) =>
  useQuery({ queryKey: keys.event(id), queryFn: () => api<{ event: EventDto }>(`/events/${id}`).then((r) => r.event) });

export const useStats = (id: string) =>
  useQuery({
    queryKey: keys.stats(id),
    queryFn: () => api<{ stats: EventStatsDto }>(`/events/${id}/stats`).then((r) => r.stats),
    refetchInterval: POLL_MS,
  });

export const useParticipants = (id: string, filter: { q?: string; status?: string; clanId?: string }) =>
  useQuery({
    queryKey: keys.participants(id, filter),
    queryFn: () => {
      const qs = new URLSearchParams(Object.entries(filter).filter(([, v]) => v) as [string, string][]);
      return api<{ participants: ParticipantDto[] }>(`/events/${id}/participants?${qs}`).then((r) => r.participants);
    },
    refetchInterval: POLL_MS,
    placeholderData: (prev) => prev,
  });

export const useClans = (id: string) =>
  useQuery({ queryKey: keys.clans(id), queryFn: () => api<{ clans: ClanDto[] }>(`/events/${id}/clans`).then((r) => r.clans) });

export const useSheets = (id: string) =>
  useQuery({
    queryKey: keys.sheets(id),
    queryFn: () => api<{ sheets: SheetSyncStatusDto }>(`/events/${id}/sheets`).then((r) => r.sheets),
    refetchInterval: 15_000,
  });

export const useAttempts = (id: string) =>
  useQuery({
    queryKey: keys.attempts(id),
    queryFn: () => api<{ attempts: CheckInAttemptDto[] }>(`/events/${id}/attempts?limit=50`).then((r) => r.attempts),
    refetchInterval: POLL_MS,
  });
