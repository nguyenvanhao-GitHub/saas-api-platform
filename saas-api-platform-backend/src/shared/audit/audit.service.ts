import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth-user';
import { RequestContext } from '../http/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { AuditAction } from './audit-actions';

export interface AuditEntry {
  action: AuditAction;
  resourceType: string;
  resourceId?: string;
  description?: string;
}

/**
 * Append-only trail of sensitive actions (key revoked, role changed, upstream
 * deleted...). Accepts a transaction client so the audit row commits or rolls
 * back together with the change it describes.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(
    actor: Partial<Pick<AuthUser, 'userId' | 'email' | 'orgId'>> | null,
    entry: AuditEntry,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    try {
      await tx.auditLog.create({
        data: {
          organizationId: actor?.orgId ?? null,
          userId: actor?.userId ?? null,
          userEmail: actor?.email ?? null,
          action: entry.action,
          resourceType: entry.resourceType,
          resourceId: entry.resourceId ?? null,
          clientIp: RequestContext.get()?.clientIp ?? null,
          userAgent: RequestContext.get()?.userAgent ?? null,
          description: entry.description ?? null,
        },
      });
    } catch (error) {
      // Inside a transaction the error must propagate so the change rolls back.
      if (tx !== this.prisma) throw error;
      this.logger.error(`Failed to write audit log for ${entry.action}`, error as Error);
    }
  }
}
