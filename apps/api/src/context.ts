import type { AppConfig } from './config';
import type { Db } from './db/client';
import type { Mailer } from './auth/mailer';
import { OtpService } from './auth/otp';
import { createGoogleVerifier, type GoogleVerifier } from './auth/google';
import { TokenService } from './auth/tokens';
import { AccountLockout, RateLimiter } from './services/ratelimit';
import type { RealtimeHub } from './services/realtime';
import type { SheetsGateway } from './services/sheets/gateway';

export interface AppDeps {
  config: AppConfig;
  db: Db;
  mailer: Mailer;
  sheets: SheetsGateway | null;
  realtime: RealtimeHub | null;
  /** Overrides Google token verification (tests). Defaults to the real verifier when GOOGLE_CLIENT_ID is set. */
  googleVerifier?: GoogleVerifier | null;
}

export interface AppContext extends AppDeps {
  tokens: TokenService;
  otp: OtpService;
  limiter: RateLimiter;
  google: GoogleVerifier | null;
  /** Failed organiser password attempts per account. */
  loginLockout: AccountLockout;
  /** Wrong sign-in codes per email address. */
  otpLockout: AccountLockout;
}

export function buildContext(deps: AppDeps): AppContext {
  if (!deps.config.jwtSecret) throw new Error('No token signing key: set JWT_SECRET or call ensureJwtSecret first');
  const limiter = new RateLimiter(deps.db);
  return {
    ...deps,
    tokens: new TokenService(deps.db, deps.config),
    otp: new OtpService(deps.db, deps.config, deps.mailer),
    limiter,
    google: deps.googleVerifier ?? (deps.config.googleClientId ? createGoogleVerifier(deps.config.googleClientId) : null),
    loginLockout: new AccountLockout(limiter, 'login', 8, 15 * 60),
    otpLockout: new AccountLockout(limiter, 'otp', 10, 15 * 60),
  };
}
