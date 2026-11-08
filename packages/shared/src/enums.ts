export const ROLES = ['admin', 'organizer', 'participant'] as const;
export type Role = (typeof ROLES)[number];

export const EVENT_STATUSES = ['draft', 'active', 'closed'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const CLAN_STRATEGIES = ['balanced', 'random'] as const;
export type ClanStrategy = (typeof CLAN_STRATEGIES)[number];

export const CHECK_IN_METHODS = ['proximity', 'organizer', 'qr'] as const;
export type CheckInMethod = (typeof CHECK_IN_METHODS)[number];

/** What caused the client to send a check-in attempt. Used for diagnostics only. */
export const CHECK_IN_TRIGGERS = ['geofence', 'background_tracking', 'foreground', 'manual'] as const;
export type CheckInTrigger = (typeof CHECK_IN_TRIGGERS)[number];

export const ASSIGNMENT_METHODS = ['auto', 'manual'] as const;
export type AssignmentMethod = (typeof ASSIGNMENT_METHODS)[number];

/** Outcomes of a proximity check-in attempt. Clients must treat these as the source of truth. */
export const CHECK_IN_OUTCOMES = [
  'checked_in',
  'already_checked_in',
  'too_far',
  'accuracy_too_low',
  'stale_location',
  'mock_location',
  'event_not_open',
  'not_registered',
] as const;
export type CheckInOutcome = (typeof CHECK_IN_OUTCOMES)[number];

export const PARTICIPANT_SOURCES = ['sheet', 'manual'] as const;
export type ParticipantSource = (typeof PARTICIPANT_SOURCES)[number];

/** Bump when the privacy notice changes in a way runners must agree to again. */
export const LOCATION_CONSENT_VERSION = '2026-11';
