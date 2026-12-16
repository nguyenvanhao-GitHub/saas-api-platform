import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { RedisService } from '../../../shared/redis/redis.service';

interface StoredSession {
  userId: string;
  orgId: string;
  familyId: string;
  /** Set once the token has been exchanged. Presenting it again = theft. */
  usedAt?: number;
}

export interface RefreshSession {
  userId: string;
  orgId: string;
  familyId: string;
}

export class RefreshTokenError extends Error {
  constructor(public readonly reason: 'invalid' | 'reused') {
    super(reason === 'reused' ? 'Refresh token reuse detected' : 'Invalid refresh token');
  }
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Opaque refresh tokens with rotation and reuse detection (OAuth 2.0 BCP).
 *
 * Every login starts a token *family*. Each refresh consumes the presented
 * token and issues the next one in the same family. If an already-consumed
 * token shows up again, someone else holds a copy, so the whole family is
 * revoked and both the attacker and the victim must log in again.
 */
@Injectable()
export class RefreshTokenStore {
  private readonly ttlSeconds: number;

  constructor(
    private readonly redis: RedisService,
    config: ConfigService,
  ) {
    this.ttlSeconds = Number(config.get('JWT_REFRESH_TTL_SECONDS', 7 * 24 * 3600));
  }

  get maxAgeMs(): number {
    return this.ttlSeconds * 1000;
  }

  async issue(userId: string, orgId: string, familyId: string = randomUUID()): Promise<string> {
    const token = randomBytes(48).toString('base64url');
    const tokenHash = hash(token);
    const session: StoredSession = { userId, orgId, familyId };
    await this.redis.setJson(`rt:${tokenHash}`, session, this.ttlSeconds);
    await this.redis.set(`rtfam:${familyId}`, tokenHash, this.ttlSeconds);
    return token;
  }

  /** Consumes `token` and returns the session plus the next token of the family. */
  async rotate(
    token: string,
    nextOrgId?: string,
  ): Promise<{ session: RefreshSession; token: string }> {
    const tokenHash = hash(token);
    const session = await this.redis.getJson<StoredSession>(`rt:${tokenHash}`);
    if (!session) throw new RefreshTokenError('invalid');

    const current = await this.redis.get(`rtfam:${session.familyId}`);
    if (session.usedAt || current !== tokenHash) {
      await this.revokeFamily(session.familyId);
      throw new RefreshTokenError('reused');
    }

    await this.redis.setJson(
      `rt:${tokenHash}`,
      { ...session, usedAt: Date.now() } satisfies StoredSession,
      this.ttlSeconds,
    );
    const orgId = nextOrgId ?? session.orgId;
    const next = await this.issue(session.userId, orgId, session.familyId);
    return { session: { userId: session.userId, orgId, familyId: session.familyId }, token: next };
  }

  async revoke(token: string): Promise<void> {
    const session = await this.redis.getJson<StoredSession>(`rt:${hash(token)}`);
    if (session) await this.revokeFamily(session.familyId);
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.redis.del(`rtfam:${familyId}`);
  }
}
