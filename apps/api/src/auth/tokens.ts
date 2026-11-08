import { and, eq, isNull } from 'drizzle-orm';
import { SignJWT, jwtVerify } from 'jose';
import type { Role, UserDto } from '@lightning/shared';
import type { AppConfig } from '../config';
import type { Db } from '../db/client';
import { refreshTokens, users } from '../db/schema';
import { unauthorized } from '../errors';
import { randomToken, sha256 } from './crypto';

export interface AccessClaims {
  sub: string;
  email: string;
  role: Role;
}

const ISSUER = 'lightning-api';
const AUDIENCE = 'lightning-clients';

export class TokenService {
  private readonly key: Uint8Array;

  constructor(
    private readonly db: Db,
    private readonly config: AppConfig,
  ) {
    this.key = new TextEncoder().encode(config.jwtSecret);
  }

  async signAccess(user: { id: string; email: string; role: Role }) {
    const expiresAt = new Date(Date.now() + this.config.accessTokenTtlSeconds * 1000);
    const token = await new SignJWT({ email: user.email, role: user.role })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(this.key);
    return { token, expiresAt };
  }

  async verifyAccess(token: string): Promise<AccessClaims> {
    try {
      const { payload } = await jwtVerify(token, this.key, { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'] });
      if (typeof payload.sub !== 'string' || typeof payload.email !== 'string' || typeof payload.role !== 'string') {
        throw new Error('malformed');
      }
      return { sub: payload.sub, email: payload.email, role: payload.role as Role };
    } catch {
      throw unauthorized('Invalid or expired access token');
    }
  }

  async issueRefresh(userId: string, userAgent: string | null) {
    const token = randomToken();
    const expiresAt = new Date(Date.now() + this.config.refreshTokenTtlDays * 86_400_000);
    const [row] = await this.db
      .insert(refreshTokens)
      .values({ userId, tokenHash: sha256(token), expiresAt, userAgent })
      .returning({ id: refreshTokens.id });
    return { token, id: row!.id, expiresAt };
  }

  async issuePair(user: typeof users.$inferSelect, userAgent: string | null) {
    const access = await this.signAccess(user);
    const refresh = await this.issueRefresh(user.id, userAgent);
    return { access, refresh, user: toUserDto(user) };
  }

  /**
   * Rotates a refresh token. Presenting an already-rotated token is treated as theft:
   * every refresh token of that user is revoked.
   */
  async rotate(presented: string, userAgent: string | null) {
    const hash = sha256(presented);
    const row = await this.db.query.refreshTokens.findFirst({ where: eq(refreshTokens.tokenHash, hash) });
    if (!row) throw unauthorized('Invalid refresh token');
    if (row.revokedAt) {
      await this.db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, row.userId), isNull(refreshTokens.revokedAt)));
      throw unauthorized('Refresh token reuse detected; please sign in again');
    }
    if (row.expiresAt < new Date()) throw unauthorized('Refresh token expired');
    const user = await this.db.query.users.findFirst({ where: eq(users.id, row.userId) });
    if (!user) throw unauthorized('Invalid refresh token');

    const pair = await this.issuePair(user, userAgent);
    const revoked = await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date(), replacedById: pair.refresh.id })
      .where(and(eq(refreshTokens.id, row.id), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    if (revoked.length === 0) {
      // Lost a race with a concurrent rotation of the same token.
      await this.db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.id, pair.refresh.id));
      throw unauthorized('Refresh token already used');
    }
    return pair;
  }

  async revoke(presented: string) {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.tokenHash, sha256(presented)), isNull(refreshTokens.revokedAt)));
  }
}

export function toUserDto(u: typeof users.$inferSelect): UserDto {
  return { id: u.id, email: u.email, name: u.name, role: u.role };
}
