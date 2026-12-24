import { AuditService } from '../../../shared/audit/audit.service';
import { RequestContext } from '../../../shared/http/request-context';
import { RedisService } from '../../../shared/redis/redis.service';
import { GmailDelivery } from '../infrastructure/gmail-delivery';
import { Injectable, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { t } from '../../../shared/i18n/translate';
import { BCRYPT_COST } from './auth.service';
import { LoginAttempts } from './login-attempts.service';

type Purpose = 'VERIFY' | 'RESET' | 'INVITE';
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const invalid = () => new BadRequestException(t('auth.token_invalid'));

@Injectable()
export class EmailActions {
  // Deliberately no HTTP mailbox. Tests inspect the local adapter via app.get().
  readonly testMailbox = new Map<string, string>();
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly gmail: GmailDelivery,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    private readonly attempts: LoginAttempts,
  ) {}
  async send(db: Prisma.TransactionClient, purpose: Purpose, email: string, memberId?: string) {
    const mode = this.config.get('NODE_ENV');
    this.ensureAvailable();
    if (this.gmail.enabled && !this.gmail.allows(email)) {
      if (purpose === 'RESET') return;
      throw new ServiceUnavailableException();
    }
    const deliveryNonce = this.gmail.enabled ? randomBytes(32).toString('hex') : null;
    const token = deliveryNonce
      ? this.gmail.token(email, purpose, deliveryNonce)
      : randomBytes(32).toString('hex');
    await db.emailAction.deleteMany({ where: { email, purpose, memberId: memberId ?? null } });
    await db.emailAction.create({
      data: {
        digest: digest(token),
        deliveryNonce,
        locale: RequestContext.getLocale(),
        nextSendAt: deliveryNonce ? new Date() : null,
        email,
        purpose,
        memberId,
        expiresAt: new Date(Date.now() + (purpose === 'INVITE' ? 1440 : 15) * 60000),
      },
    });
    if (deliveryNonce) return;
    if (mode === 'test') this.testMailbox.set(purpose + ':' + email, token);
    else {
      await mkdir('node_modules/.local-mail', { recursive: true, mode: 0o700 });
      await writeFile(
        'node_modules/.local-mail/' + digest(token) + '.json',
        JSON.stringify({ email, purpose, token }),
        { flag: 'wx', mode: 0o600 },
      );
    }
  }
  private ensureAvailable() {
    if (this.gmail.enabled) return;
    if (
      this.config.get('NODE_ENV') !== 'test' &&
      (this.config.get('NODE_ENV') !== 'development' || this.config.get('LOCAL_MAILBOX') !== 'true')
    )
      throw new ServiceUnavailableException();
  }
  async request(email: string, purpose: 'VERIFY' | 'RESET') {
    this.ensureAvailable();
    if (
      this.config.get('NODE_ENV') !== 'test' &&
      !(await this.redis.setIfAbsent('lock:mail:' + purpose + ':' + digest(email), '1', 60))
    )
      return;
    const user = await this.prisma.user.findFirst({
      where: { email, isDeleted: false, status: 'ACTIVE' },
    });
    if (user) await this.prisma.$transaction((db) => this.send(db, purpose, email));
  }

  /** Joins the organization the token was sent for and returns it. */
  async acceptInvitation(token: string, userId: string) {
    const memberId = await this.consume(token, 'INVITE', userId);
    const { role, organization } = await this.prisma.teamMember.findUniqueOrThrow({
      where: { id: memberId! },
      select: { role: true, organization: true },
    });
    const { id, name, slug, suspendedAt } = organization;
    return { id, name, slug, role, suspended: Boolean(suspendedAt) };
  }

  /** Uses a token once. Returns the membership it was about, if any. */
  async consume(
    token: string,
    purpose: Purpose,
    userId?: string,
    password?: string,
  ): Promise<string | null> {
    const where = { digest: digest(token), purpose, expiresAt: { gt: new Date() } };
    const action = await this.prisma.emailAction.findFirst({ where });
    if (!action) throw invalid();
    const hash = password ? await bcrypt.hash(password, BCRYPT_COST) : undefined;
    await this.prisma.$transaction(async (db) => {
      const removed = await db.emailAction.deleteMany({
        where: { ...where, expiresAt: { gt: new Date() } },
      });
      if (!removed.count) throw invalid();
      const current = await db.user.findFirst({
        where: { id: userId, email: action.email, status: 'ACTIVE', isDeleted: false },
      });
      if (!current) throw invalid();
      if (purpose === 'INVITE') {
        if (!userId || !action.memberId) throw invalid();
        const result = await db.teamMember.updateMany({
          where: {
            id: action.memberId,
            invitedEmail: current.email,
            isDeleted: false,
            status: 'PENDING',
            role: { not: 'OWNER' },
            organization: { isDeleted: false },
          },
          data: { userId, status: 'ACTIVE' },
        });
        if (!result.count) throw invalid();
        const member = await db.teamMember.findUniqueOrThrow({ where: { id: action.memberId } });
        await this.audit.record(
          { userId, email: current.email, orgId: member.organizationId },
          {
            action: 'INVITATION_ACCEPTED',
            resourceType: 'TEAM_MEMBER',
            resourceId: member.id,
            description: member.role,
          },
          db,
        );
      }
      if (purpose === 'RESET' && !hash) throw invalid();
      await db.user.update({
        where: { id: current.id },
        data: {
          verifiedAt: new Date(),
          ...(hash ? { passwordHash: hash, sessionVersion: { increment: 1 } } : {}),
        },
      });
      if (hash) {
        await db.emailAction.deleteMany({ where: { email: current.email, purpose: 'RESET' } });
        await this.audit.record(
          { userId: current.id, email: current.email },
          { action: 'PASSWORD_RESET', resourceType: 'USER', resourceId: current.id },
          db,
        );
      }
    });
    if (hash) await this.attempts.clear(action.email);
    return action.memberId;
  }
}
