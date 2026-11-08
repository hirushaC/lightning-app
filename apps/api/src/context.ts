import type { AppConfig } from './config';
import type { Db } from './db/client';
import type { Mailer } from './auth/mailer';
import { OtpService } from './auth/otp';
import { TokenService } from './auth/tokens';
import type { RealtimeHub } from './services/realtime';
import type { SheetsGateway } from './services/sheets/gateway';

export interface AppDeps {
  config: AppConfig;
  db: Db;
  mailer: Mailer;
  sheets: SheetsGateway | null;
  realtime: RealtimeHub | null;
}

export interface AppContext extends AppDeps {
  tokens: TokenService;
  otp: OtpService;
}

export function buildContext(deps: AppDeps): AppContext {
  if (!deps.config.jwtSecret) throw new Error('No token signing key: set JWT_SECRET or call ensureJwtSecret first');
  return { ...deps, tokens: new TokenService(deps.db, deps.config), otp: new OtpService(deps.db, deps.config, deps.mailer) };
}
