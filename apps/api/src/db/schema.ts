import { sql } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  ASSIGNMENT_METHODS,
  CHECK_IN_METHODS,
  CHECK_IN_OUTCOMES,
  CHECK_IN_TRIGGERS,
  CLAN_STRATEGIES,
  EVENT_STATUSES,
  PARTICIPANT_SOURCES,
  ROLES,
} from '@lightning/shared';

const tz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => tz('created_at').notNull().defaultNow();

export const roleEnum = pgEnum('user_role', ROLES);
export const eventStatusEnum = pgEnum('event_status', EVENT_STATUSES);
export const clanStrategyEnum = pgEnum('clan_strategy', CLAN_STRATEGIES);
export const checkInMethodEnum = pgEnum('check_in_method', CHECK_IN_METHODS);
export const checkInTriggerEnum = pgEnum('check_in_trigger', CHECK_IN_TRIGGERS);
export const checkInOutcomeEnum = pgEnum('check_in_outcome', CHECK_IN_OUTCOMES);
export const assignmentMethodEnum = pgEnum('assignment_method', ASSIGNMENT_METHODS);
export const participantSourceEnum = pgEnum('participant_source', PARTICIPANT_SOURCES);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Always stored lower-cased. */
    email: text('email').notNull(),
    name: text('name'),
    role: roleEnum('role').notNull().default('participant'),
    passwordHash: text('password_hash'),
    /** When the runner agreed to share their location for check-in, and which notice they saw. */
    locationConsentAt: tz('location_consent_at'),
    locationConsentVersion: text('location_consent_version'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('users_email_key').on(t.email)],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: tz('expires_at').notNull(),
    revokedAt: tz('revoked_at'),
    replacedById: uuid('replaced_by_id'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('refresh_tokens_hash_key').on(t.tokenHash), index('refresh_tokens_user_idx').on(t.userId)],
);

export const otpCodes = pgTable(
  'otp_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: tz('expires_at').notNull(),
    attempts: integer('attempts').notNull().default(0),
    consumedAt: tz('consumed_at'),
    createdAt: createdAt(),
  },
  (t) => [index('otp_codes_email_idx').on(t.email, t.createdAt)],
);

export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  venueName: text('venue_name'),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  checkinRadiusM: integer('checkin_radius_m').notNull().default(10),
  maxAccuracyM: integer('max_accuracy_m').notNull().default(25),
  wakeRadiusM: integer('wake_radius_m').notNull().default(150),
  checkinOpensAt: tz('checkin_opens_at').notNull(),
  checkinClosesAt: tz('checkin_closes_at').notNull(),
  status: eventStatusEnum('status').notNull().default('draft'),
  clanStrategy: clanStrategyEnum('clan_strategy').notNull().default('balanced'),
  timezone: text('timezone').notNull().default('UTC'),
  /** Bumped in the same transaction as every change dashboards care about; clients poll it cheaply. */
  changeVersion: integer('change_version').notNull().default(0),
  allowWebCheckin: boolean('allow_web_checkin').notNull().default(true),
  createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: tz('updated_at').notNull().defaultNow(),
});

export const eventOrganizers = pgTable(
  'event_organizers',
  {
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] })],
);

export const participants = pgTable(
  'participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    /** Lower-cased; this is how a signed-in participant is matched to their registration. */
    email: text('email').notNull(),
    fullName: text('full_name').notNull(),
    phone: text('phone'),
    formData: jsonb('form_data').$type<Record<string, string>>().notNull().default({}),
    source: participantSourceEnum('source').notNull().default('manual'),
    sourceRow: integer('source_row'),
    createdAt: createdAt(),
    updatedAt: tz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('participants_event_email_key').on(t.eventId, t.email),
    index('participants_email_idx').on(t.email),
  ],
);

export const clans = pgTable(
  'clans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color').notNull().default('#6366f1'),
    capacity: integer('capacity'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('clans_event_name_key').on(t.eventId, t.name)],
);

export const checkIns = pgTable(
  'check_ins',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    participantId: uuid('participant_id').notNull().references(() => participants.id, { onDelete: 'cascade' }),
    checkedInAt: tz('checked_in_at').notNull().defaultNow(),
    method: checkInMethodEnum('method').notNull(),
    /** Plausibility notes for organiser review; empty for trusted check-ins. */
    reviewFlags: text('review_flags').array().notNull().default(sql`'{}'::text[]`),
    reviewedAt: tz('reviewed_at'),
    reviewedById: uuid('reviewed_by_id').references(() => users.id, { onDelete: 'set null' }),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    accuracyM: doublePrecision('accuracy_m'),
    distanceM: doublePrecision('distance_m'),
    platform: text('platform'),
    trigger: checkInTriggerEnum('trigger'),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    revokedAt: tz('revoked_at'),
    revokedById: uuid('revoked_by_id').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    // The database-level guarantee against duplicate check-ins: at most one active row per participant.
    uniqueIndex('check_ins_one_active_per_participant')
      .on(t.eventId, t.participantId)
      .where(sql`${t.revokedAt} IS NULL`),
    index('check_ins_event_time_idx').on(t.eventId, t.checkedInAt),
  ],
);

/** Every proximity attempt, accepted or not. Essential for validating behaviour on real devices. */
export const checkInAttempts = pgTable(
  'check_in_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    participantId: uuid('participant_id').references(() => participants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    outcome: checkInOutcomeEnum('outcome').notNull(),
    trigger: checkInTriggerEnum('trigger').notNull(),
    platform: text('platform'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    accuracyM: doublePrecision('accuracy_m'),
    distanceM: doublePrecision('distance_m'),
    fixAgeSeconds: doublePrecision('fix_age_seconds'),
    mocked: boolean('mocked'),
    clientRequestId: text('client_request_id'),
    createdAt: createdAt(),
  },
  (t) => [index('check_in_attempts_event_time_idx').on(t.eventId, t.createdAt)],
);

/** Current clan of a participant within an event. */
export const clanAssignments = pgTable(
  'clan_assignments',
  {
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    participantId: uuid('participant_id').notNull().references(() => participants.id, { onDelete: 'cascade' }),
    clanId: uuid('clan_id').notNull().references(() => clans.id, { onDelete: 'cascade' }),
    method: assignmentMethodEnum('method').notNull(),
    assignedById: uuid('assigned_by_id').references(() => users.id, { onDelete: 'set null' }),
    assignedAt: tz('assigned_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.participantId] }), index('clan_assignments_clan_idx').on(t.clanId)],
);

/** Append-only log of every clan change. */
export const clanAssignmentHistory = pgTable(
  'clan_assignment_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    participantId: uuid('participant_id').notNull().references(() => participants.id, { onDelete: 'cascade' }),
    fromClanId: uuid('from_clan_id').references(() => clans.id, { onDelete: 'set null' }),
    toClanId: uuid('to_clan_id').references(() => clans.id, { onDelete: 'set null' }),
    method: assignmentMethodEnum('method').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason'),
    createdAt: createdAt(),
  },
  (t) => [index('clan_history_participant_idx').on(t.participantId, t.createdAt)],
);

export const sheetConfigs = pgTable('sheet_configs', {
  eventId: uuid('event_id')
    .primaryKey()
    .references(() => events.id, { onDelete: 'cascade' }),
  sourceSpreadsheetId: text('source_spreadsheet_id').notNull(),
  sourceRange: text('source_range').notNull(),
  emailColumn: text('email_column').notNull(),
  nameColumn: text('name_column').notNull(),
  phoneColumn: text('phone_column'),
  targetSpreadsheetId: text('target_spreadsheet_id'),
  targetWorksheet: text('target_worksheet').notNull().default('Check-ins'),
  autoImportMinutes: integer('auto_import_minutes'),
  lastImportAttemptAt: tz('last_import_attempt_at'),
  lastImportedAt: tz('last_imported_at'),
  lastImportStatus: text('last_import_status'),
  lastImportError: text('last_import_error'),
  exportDirty: boolean('export_dirty').notNull().default(true),
  exportRequestedAt: tz('export_requested_at'),
  lastExportedAt: tz('last_exported_at'),
  lastExportStatus: text('last_export_status'),
  lastExportError: text('last_export_error'),
  updatedAt: tz('updated_at').notNull().defaultNow(),
});

/** Fixed-window counters for the Postgres-backed rate limiter (see services/ratelimit.ts). */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: tz('window_start').notNull(),
    count: integer('count').notNull().default(0),
    expiresAt: tz('expires_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] }), index('rate_limits_expires_idx').on(t.expiresAt)],
);

/** Server-generated settings, e.g. the token signing key when JWT_SECRET is not provided. */
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  createdAt: createdAt(),
});

/** Who did what in an event. Written by a hook on every successful organiser change. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull(),
    /** Method and route pattern, for example "PUT /events/:eventId/participants/:participantId/clan". */
    action: text('action').notNull(),
    targetId: text('target_id'),
    createdAt: createdAt(),
  },
  (t) => [index('audit_log_event_time_idx').on(t.eventId, t.createdAt)],
);
