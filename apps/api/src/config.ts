import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().min(1),
  /** Optional: when unset, a key is generated inside the database on first start (see secrets.ts). */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters').optional(),
  WEB_ORIGINS: z.string().default('http://localhost:3000'),
  COOKIE_SECURE: bool,
  GOOGLE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  /** OAuth client id for "continue with Google". Public, not a secret. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  /** Precise coordinates in check-in attempts are wiped after this many days. */
  RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
  SHEETS_WORKER_ENABLED: z.string().optional().transform((v) => v !== 'false'),
  SHEETS_WORKER_INTERVAL_MS: z.coerce.number().int().min(1000).default(5000),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('Lightning <no-reply@example.com>'),
  DEV_OTP_ECHO: bool,
  CHECKIN_MAX_FIX_AGE_SECONDS: z.coerce.number().int().min(10).default(120),
  TRUST_PROXY: bool,
  ALLOW_CONSOLE_MAIL: bool,
  BOOTSTRAP_ADMIN_EMAIL: z.string().optional(),
  DEMO_EMAIL_DOMAIN: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

export interface AppConfig {
  env: Env['NODE_ENV'];
  port: number;
  host: string;
  databaseUrl: string;
  /** Empty until resolved by ensureJwtSecret when JWT_SECRET is not set. */
  jwtSecret: string;
  /** The only address allowed to create the first admin account through /auth/bootstrap. */
  bootstrapAdminEmail: string | null;
  /**
   * Demo only: sign-in codes for addresses on this domain are returned in the API response instead of
   * being emailed, so demo runner accounts work without email. Use a reserved domain such as
   * lightning.test that cannot receive mail, and unset it before real use.
   */
  demoEmailDomain: string | null;
  webOrigins: string[];
  cookieSecure: boolean;
  googleServiceAccountJson: string | null;
  googleClientId: string | null;
  retentionDays: number;
  sheetsWorkerEnabled: boolean;
  sheetsWorkerIntervalMs: number;
  smtpUrl: string | null;
  mailFrom: string;
  /** Only ever true outside production. */
  devOtpEcho: boolean;
  maxFixAgeSeconds: number;
  trustProxy: boolean;
  /** Production without SMTP: write sign-in codes to the server log instead of emailing them. */
  allowConsoleMail: boolean;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  otpTtlMinutes: number;
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const e = parsed.data;
  return {
    env: e.NODE_ENV,
    port: e.PORT,
    host: e.HOST,
    databaseUrl: e.DATABASE_URL,
    jwtSecret: e.JWT_SECRET ?? '',
    bootstrapAdminEmail: e.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() || null,
    demoEmailDomain: e.DEMO_EMAIL_DOMAIN?.trim().toLowerCase().replace(/^@/, '') || null,
    webOrigins: e.WEB_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
    cookieSecure: e.COOKIE_SECURE || e.NODE_ENV === 'production',
    googleServiceAccountJson: e.GOOGLE_SERVICE_ACCOUNT_JSON || null,
    googleClientId: e.GOOGLE_CLIENT_ID || null,
    retentionDays: e.RETENTION_DAYS,
    sheetsWorkerEnabled: e.SHEETS_WORKER_ENABLED,
    sheetsWorkerIntervalMs: e.SHEETS_WORKER_INTERVAL_MS,
    smtpUrl: e.SMTP_URL || null,
    mailFrom: e.MAIL_FROM,
    devOtpEcho: e.DEV_OTP_ECHO && e.NODE_ENV !== 'production',
    maxFixAgeSeconds: e.CHECKIN_MAX_FIX_AGE_SECONDS,
    trustProxy: e.TRUST_PROXY,
    allowConsoleMail: e.ALLOW_CONSOLE_MAIL,
    accessTokenTtlSeconds: 15 * 60,
    refreshTokenTtlDays: 30,
    otpTtlMinutes: 10,
  };
}

/** Risky settings that are fine in development but should be loud in production. */
export function configWarnings(config: AppConfig): string[] {
  if (config.env !== 'production') return [];
  const out: string[] = [];
  if (config.demoEmailDomain) {
    out.push(`DEMO_EMAIL_DOMAIN is set (${config.demoEmailDomain}): sign-in codes for that domain are returned in API responses. Remove it.`);
  }
  if (config.allowConsoleMail && !config.smtpUrl) {
    out.push('ALLOW_CONSOLE_MAIL is on and SMTP_URL is unset: sign-in codes are written to the logs. Configure SMTP_URL.');
  }
  return out;
}
