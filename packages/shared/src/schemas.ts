import { z } from 'zod';
import {
  CHECK_IN_TRIGGERS,
  CLAN_STRATEGIES,
  EVENT_STATUSES,
} from './enums';

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const email = z.email().transform((v) => v.trim().toLowerCase());

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(12, 'Use at least 12 characters').max(200),
});

export const otpRequestSchema = z.object({ email });

export const otpVerifySchema = z.object({
  email,
  code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits'),
});

export const refreshSchema = z.object({ refreshToken: z.string().min(20).optional() });

const eventFields = {
  name: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullish(),
  venueName: z.string().max(200).nullish(),
  latitude,
  longitude,
  /** Radius the backend enforces for a proximity check-in. */
  checkinRadiusM: z.number().int().min(5).max(5000),
  /** Reported GPS accuracy must be at or below this value. */
  maxAccuracyM: z.number().int().min(5).max(500),
  /** Radius of the OS geofence used only to wake the app. Clamped to at least 100 m on device. */
  wakeRadiusM: z.number().int().min(100).max(5000),
  checkinOpensAt: z.iso.datetime({ offset: true }),
  checkinClosesAt: z.iso.datetime({ offset: true }),
  status: z.enum(EVENT_STATUSES),
  clanStrategy: z.enum(CLAN_STRATEGIES),
  timezone: z.string().min(1).max(64),
  /** When false, check-ins from the browser are refused (phones and the venue QR code still work). */
  allowWebCheckin: z.boolean(),
};

export const eventCreateSchema = z
  .object({
    ...eventFields,
    checkinRadiusM: eventFields.checkinRadiusM.default(10),
    maxAccuracyM: eventFields.maxAccuracyM.default(25),
    wakeRadiusM: eventFields.wakeRadiusM.default(150),
    status: eventFields.status.default('draft'),
    clanStrategy: eventFields.clanStrategy.default('balanced'),
    timezone: eventFields.timezone.default('UTC'),
    allowWebCheckin: eventFields.allowWebCheckin.default(true),
  })
  .refine((e) => new Date(e.checkinClosesAt) > new Date(e.checkinOpensAt), {
    message: 'Check-in must close after it opens',
    path: ['checkinClosesAt'],
  });
export type EventCreateInput = z.input<typeof eventCreateSchema>;

export const eventUpdateSchema = z.object(eventFields).partial();
export type EventUpdateInput = z.input<typeof eventUpdateSchema>;

export const clanCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#6366f1'),
  capacity: z.number().int().min(1).nullish(),
  sortOrder: z.number().int().default(0),
});
export type ClanCreateInput = z.input<typeof clanCreateSchema>;
export const clanUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  capacity: z.number().int().min(1).nullable(),
  sortOrder: z.number().int(),
}).partial();

export const participantCreateSchema = z.object({
  email,
  fullName: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(50).nullish(),
});
export const participantUpdateSchema = participantCreateSchema.partial();

/** Most rows one CSV import may carry. Larger lists go in several files. */
export const IMPORT_MAX_ROWS = 5000;

/** Bulk add from a CSV file. Extra columns are kept as the runner's form answers. */
export const participantImportSchema = z.object({
  rows: z
    .array(
      participantCreateSchema.extend({
        formData: z.record(z.string().max(200), z.string().max(2000)).optional(),
      }),
    )
    .min(1)
    .max(IMPORT_MAX_ROWS),
});
export type ParticipantImportInput = z.input<typeof participantImportSchema>;

export interface ImportResultDto {
  /** New records created. */
  added: number;
  /** Already there (same email), left as they were or, for organisers, given the new role. */
  existing: number;
  /** Rows dropped because the same email appeared earlier in the file. */
  duplicates: number;
}

export const organizerImportSchema = z.object({
  rows: z
    .array(
      z.object({
        email,
        name: z.string().trim().max(200).nullish(),
        role: z.enum(['organizer', 'admin']).default('organizer'),
      }),
    )
    .min(1)
    .max(500),
});
export type OrganizerImportInput = z.input<typeof organizerImportSchema>;

export const clanAssignSchema = z.object({
  clanId: z.uuid().nullable(),
  reason: z.string().max(500).nullish(),
});

export const checkInRequestSchema = z.object({
  latitude,
  longitude,
  accuracyM: z.number().min(0).max(100_000),
  /** When the device recorded the fix (ISO 8601). Used to reject stale fixes. */
  recordedAt: z.iso.datetime({ offset: true }),
  /** Android reports whether a fix came from a mock provider. */
  mocked: z.boolean().optional(),
  platform: z.enum(['ios', 'android', 'web', 'other']).default('other'),
  trigger: z.enum(CHECK_IN_TRIGGERS).default('foreground'),
  /** Client-generated id so retries of the same attempt are recognisable in logs. */
  clientRequestId: z.string().max(100).optional(),
});
export type CheckInRequest = z.input<typeof checkInRequestSchema>;

/** A runner scanned the rotating code shown by the organiser at the venue. */
export const qrCheckInSchema = z.object({ token: z.string().min(8).max(200) });

export const sheetConfigSchema = z.object({
  sourceSpreadsheetId: z.string().trim().min(10).max(200),
  /** Worksheet (tab) name or A1 range of the Google Form responses, e.g. "Form Responses 1". */
  sourceRange: z.string().trim().min(1).max(200),
  emailColumn: z.string().trim().min(1).max(200),
  nameColumn: z.string().trim().min(1).max(200),
  phoneColumn: z.string().trim().max(200).nullish(),
  /** Defaults to the source spreadsheet when omitted. */
  targetSpreadsheetId: z.string().trim().min(10).max(200).nullish(),
  targetWorksheet: z.string().trim().min(1).max(100).default('Check-ins'),
  autoImportMinutes: z.number().int().min(5).max(1440).nullish(),
});
export type SheetConfigInput = z.input<typeof sheetConfigSchema>;

export const organizerAddSchema = z.object({ email });
