import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { RedisService } from '../../../shared/redis/redis.service';

interface StoredSession {
  userId: string;
  orgId: string;
  familyId: string;
  version?: number;
  factor?: string;
  /** Written by versions before the atomic claim; still honoured. */
  usedAt?: number;
}

export interface RefreshSession {
  userId: string;
  orgId: string;
  familyId: string;
  version?: number;
  factor?: string;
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
 *
 * Consuming is an atomic claim (SET NX), so two concurrent refreshes cannot
 * both mint a successor. Browsers share the cookie between tabs: when two tabs
 * refresh at the same moment, the second request carries the token the first
 * one just consumed. Within a short grace period that request gets a session
 * (an access token) but no new refresh token, and the family stays alive.
 * After the grace period a replay is treated as theft.
 */
@Injectable()
export class RefreshTokenStore {
  private readonly ttlSeconds: number;
  private readonly reuseGraceMs: number;

  constructor(
    private readonly redis: RedisService,
    config: ConfigService,
  ) {
    this.ttlSeconds = Number(config.get('JWT_REFRESH_TTL_SECONDS', 7 * 24 * 3600));
    this.reuseGraceMs = Number(config.get('JWT_REFRESH_REUSE_GRACE_SECONDS', 20)) * 1000;
  }

  get maxAgeMs(): number {
    return this.ttlSeconds * 1000;
  }

  async issue(
    userId: string,
    orgId: string,
    familyId: string = randomUUID(),
    version?: number,
    factor?: string,
  ): Promise<string> {
    const token = randomBytes(48).toString('base64url');
    const tokenHash = hash(token);
    const session: StoredSession = { userId, orgId, familyId, version, factor };
    await this.redis.setJson(`rt:${tokenHash}`, session, this.ttlSeconds);
    await this.redis.set(`rtfam:${familyId}`, tokenHash, this.ttlSeconds);
    return token;
  }

  /**
   * Consumes `token` and returns the session plus the next token of the family.
   * `token` is null when the request is a concurrent duplicate within the grace
   * period: the caller answers with an access token and leaves the cookie alone.
   */
  async rotate(
    token: string,
    nextOrgId?: string,
  ): Promise<{ session: RefreshSession; token: string | null }> {
    const tokenHash = hash(token);
    const session = await this.redis.getJson<StoredSession>(`rt:${tokenHash}`);
    if (!session) throw new RefreshTokenError('invalid');
    const familyHead = await this.redis.get(`rtfam:${session.familyId}`);
    if (!familyHead) throw new RefreshTokenError('invalid'); // revoked or expired

    const now = Date.now();
    const claimed = await this.redis.setIfAbsent(
      `rtused:${tokenHash}`,
      String(now),
      this.ttlSeconds,
    );
    if (claimed) {
      if (familyHead !== tokenHash || session.usedAt) return this.reuseDetected(session);
      const orgId = nextOrgId ?? session.orgId;
      const next = await this.issue(
        session.userId,
        orgId,
        session.familyId,
        session.version,
        session.factor,
      );
      return {
        session: { ...session, orgId },
        token: next,
      };
    }

    const usedAt = Number(await this.redis.get(`rtused:${tokenHash}`));
    if (now - usedAt <= this.reuseGraceMs) {
      // Another tab refreshed with the same cookie a moment ago.
      if (nextOrgId) throw new RefreshTokenError('invalid'); // retried after a fresh refresh
      const { userId, orgId, familyId } = session;
      return {
        session: { userId, orgId, familyId, version: session.version, factor: session.factor },
        token: null,
      };
    }
    return this.reuseDetected(session);
  }

  private async reuseDetected(session: StoredSession): Promise<never> {
    await this.revokeFamily(session.familyId);
    throw new RefreshTokenError('reused');
  }

  /** Ends the session the token belongs to and says which one that was. */
  async revoke(token: string): Promise<RefreshSession | null> {
    const session = await this.redis.getJson<StoredSession>(`rt:${hash(token)}`);
    if (session) await this.revokeFamily(session.familyId);
    return session;
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.redis.del(`rtfam:${familyId}`);
  }
}
