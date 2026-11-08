import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { AppConfig } from '../config';
import type { Db } from '../db/client';
import { otpCodes, participants, users } from '../db/schema';
import { AppError, unauthorized } from '../errors';
import { hmac, safeEqualHex, sixDigitCode } from './crypto';
import type { Mailer } from './mailer';

const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 30_000;

export class OtpService {
  constructor(
    private readonly db: Db,
    private readonly config: AppConfig,
    private readonly mailer: Mailer,
  ) {}

  private hash(email: string, code: string) {
    return hmac(this.config.jwtSecret, `otp:${email}:${code}`);
  }

  /**
   * Sends a one-time code, but only to addresses that are already registered for an event
   * (imported from the Google Form) or that belong to an existing user. The response never
   * reveals whether the address is known.
   */
  async request(email: string, opts: { allowUnknown?: boolean } = {}): Promise<{ devCode?: string }> {
    const known =
      opts.allowUnknown ||
      !!(
        (await this.db.query.participants.findFirst({ where: eq(participants.email, email), columns: { id: true } })) ??
        (await this.db.query.users.findFirst({ where: eq(users.email, email), columns: { id: true } }))
      );
    if (!known) return {};

    const recent = await this.db.query.otpCodes.findFirst({
      where: and(eq(otpCodes.email, email), gt(otpCodes.createdAt, new Date(Date.now() - RESEND_COOLDOWN_MS))),
    });
    if (recent) throw new AppError(429, 'too_many_requests', 'Please wait before requesting another code');

    const code = sixDigitCode();
    await this.db.insert(otpCodes).values({
      email,
      codeHash: this.hash(email, code),
      expiresAt: new Date(Date.now() + this.config.otpTtlMinutes * 60_000),
    });
    const demo = !!this.config.demoEmailDomain && email.endsWith(`@${this.config.demoEmailDomain}`);
    if (demo) return { devCode: code };
    await this.mailer.send(
      email,
      'Your Lightning sign-in code',
      `Your sign-in code is ${code}. It expires in ${this.config.otpTtlMinutes} minutes.\n\nIf you did not request it, ignore this email.`,
    );
    return this.config.devOtpEcho ? { devCode: code } : {};
  }

  /** Checks and consumes a code. Wrong guesses count towards a lockout. */
  async consume(email: string, code: string): Promise<void> {
    const row = await this.db.query.otpCodes.findFirst({
      where: and(eq(otpCodes.email, email), isNull(otpCodes.consumedAt), gt(otpCodes.expiresAt, new Date())),
      orderBy: desc(otpCodes.createdAt),
    });
    if (!row || row.attempts >= MAX_ATTEMPTS) throw unauthorized('Invalid or expired code');

    if (!safeEqualHex(row.codeHash, this.hash(email, code))) {
      await this.db.update(otpCodes).set({ attempts: sql`${otpCodes.attempts} + 1` }).where(eq(otpCodes.id, row.id));
      throw unauthorized('Invalid or expired code');
    }
    const consumed = await this.db
      .update(otpCodes)
      .set({ consumedAt: new Date() })
      .where(and(eq(otpCodes.id, row.id), isNull(otpCodes.consumedAt)))
      .returning({ id: otpCodes.id });
    if (consumed.length === 0) throw unauthorized('Invalid or expired code');
  }

  /** Verifies a code and returns the (possibly newly created) participant user. */
  async verify(email: string, code: string) {
    await this.consume(email, code);
    return this.userForVerifiedEmail(email);
  }

  /** The account for an email address that has already been proven (by a code or by Google). */
  async userForVerifiedEmail(email: string) {
    const existing = await this.db.query.users.findFirst({ where: eq(users.email, email) });
    if (existing) return existing;
    const reg = await this.db.query.participants.findFirst({ where: eq(participants.email, email) });
    const [created] = await this.db
      .insert(users)
      .values({ email, name: reg?.fullName ?? null, role: 'participant' })
      .onConflictDoUpdate({ target: users.email, set: { email } })
      .returning();
    return created!;
  }
}
