import type {
  AssignmentMethod,
  CheckInMethod,
  CheckInOutcome,
  CheckInTrigger,
  ClanStrategy,
  EventStatus,
  ParticipantSource,
  Role,
} from './enums';

export interface UserDto {
  id: string;
  email: string;
  name: string | null;
  role: Role;
}

export interface EventDto {
  id: string;
  name: string;
  description: string | null;
  venueName: string | null;
  latitude: number;
  longitude: number;
  checkinRadiusM: number;
  maxAccuracyM: number;
  wakeRadiusM: number;
  checkinOpensAt: string;
  checkinClosesAt: string;
  status: EventStatus;
  clanStrategy: ClanStrategy;
  timezone: string;
  allowWebCheckin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ClanDto {
  id: string;
  eventId: string;
  name: string;
  color: string;
  capacity: number | null;
  sortOrder: number;
  memberCount: number;
}

export interface ClanRefDto {
  id: string;
  name: string;
  color: string;
}

export interface CheckInDto {
  id: string;
  checkedInAt: string;
  method: CheckInMethod;
  distanceM: number | null;
  accuracyM: number | null;
  /** Why an organiser may want to look at this check-in (for example `web`, `same_coords`). */
  reviewFlags: string[];
  reviewedAt: string | null;
}

export interface ParticipantDto {
  id: string;
  eventId: string;
  email: string;
  fullName: string;
  phone: string | null;
  source: ParticipantSource;
  formData: Record<string, string>;
  checkIn: CheckInDto | null;
  clan: ClanRefDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentHistoryDto {
  id: string;
  fromClan: ClanRefDto | null;
  toClan: ClanRefDto | null;
  method: AssignmentMethod;
  actorEmail: string | null;
  reason: string | null;
  createdAt: string;
}

export interface CheckInAttemptDto {
  id: string;
  participantId: string | null;
  participantName: string | null;
  outcome: CheckInOutcome;
  trigger: CheckInTrigger;
  platform: string | null;
  distanceM: number | null;
  accuracyM: number | null;
  createdAt: string;
}

export interface EventStatsDto {
  registered: number;
  checkedIn: number;
  unassigned: number;
  clans: { id: string; name: string; color: string; capacity: number | null; memberCount: number }[];
  recent: { participantId: string; fullName: string; checkedInAt: string; clan: ClanRefDto | null; method: CheckInMethod }[];
}

export interface SheetSyncStatusDto {
  configured: boolean;
  serviceAccountEmail: string | null;
  config: {
    sourceSpreadsheetId: string;
    sourceRange: string;
    emailColumn: string;
    nameColumn: string;
    phoneColumn: string | null;
    targetSpreadsheetId: string | null;
    targetWorksheet: string;
    autoImportMinutes: number | null;
  } | null;
  lastImportedAt: string | null;
  lastImportStatus: string | null;
  lastImportError: string | null;
  lastExportedAt: string | null;
  lastExportStatus: string | null;
  lastExportError: string | null;
  exportPending: boolean;
}

export interface ImportSummaryDto {
  inserted: number;
  updated: number;
  unchanged: number;
  skipped: { row: number; reason: string }[];
}

/** The participant-facing view used by the mobile app. */
export interface MyEventDto {
  event: Pick<
    EventDto,
    | 'id'
    | 'name'
    | 'description'
    | 'venueName'
    | 'latitude'
    | 'longitude'
    | 'checkinRadiusM'
    | 'maxAccuracyM'
    | 'wakeRadiusM'
    | 'checkinOpensAt'
    | 'checkinClosesAt'
    | 'status'
    | 'timezone'
  >;
  participant: { id: string; fullName: string; email: string };
  checkIn: CheckInDto | null;
  clan: ClanRefDto | null;
  /** True when the server would currently accept a proximity check-in (open window, not yet checked in). */
  checkInOpen: boolean;
  serverTime: string;
}

export interface CheckInResultDto {
  outcome: CheckInOutcome;
  message: string;
  /** Server-computed distance from the venue, when a location was evaluated. */
  distanceM: number | null;
  checkIn: CheckInDto | null;
  clan: ClanRefDto | null;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  user: UserDto;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

/** Messages pushed to organizer dashboards over Server-Sent Events. */
export type LiveEventMessage =
  | { type: 'check_in'; eventId: string; participantId: string }
  | { type: 'check_in_revoked'; eventId: string; participantId: string }
  | { type: 'clan_assigned'; eventId: string; participantId: string }
  | { type: 'participants_changed'; eventId: string }
  | { type: 'clans_changed'; eventId: string }
  | { type: 'event_changed'; eventId: string }
  | { type: 'sheet_status'; eventId: string };
