import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { ListAuditLogsQuery } from '../presentation/http/dto/observability.dto';
import { AlertsService, AuditLogService } from './alerts-notifications.service';

describe('AlertsService', () => {
  it('stores the test notification and tells the open console about it', async () => {
    const prisma = {
      usageAlert: {
        findFirst: jest.fn().mockResolvedValue({ id: 'a-1', thresholdPercentage: 80 }),
      },
      notification: { create: jest.fn().mockResolvedValue({}) },
    };
    const realtime = { emitNotification: jest.fn() };
    const service = new AlertsService(
      prisma as unknown as PrismaService,
      realtime as unknown as RealtimeGateway,
    );
    await service.sendTest({ userId: 'u-1', orgId: 'org-1' } as AuthUser, 'a-1');
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(realtime.emitNotification).toHaveBeenCalledWith('u-1', {
      event: 'alert:test',
      alertId: 'a-1',
    });
  });
});

describe('AuditLogService', () => {
  const query = (input: object) => plainToInstance(ListAuditLogsQuery, input);

  it('filters by action and by part of the email or the description', async () => {
    const auditLog = {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    };
    const service = new AuditLogService({ auditLog } as unknown as PrismaService);
    await service.list(query({ action: 'LOGIN', search: ' acme ' }));
    const contains = { contains: 'acme', mode: 'insensitive' };
    const where = {
      isDeleted: false,
      action: 'LOGIN',
      OR: [{ userEmail: contains }, { description: contains }],
    };
    expect(auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(auditLog.count).toHaveBeenCalledWith({ where });

    await service.list(query({ search: '  ' }));
    expect(auditLog.count).toHaveBeenLastCalledWith({ where: { isDeleted: false } });
  });

  it('refuses an action that does not exist', () => {
    expect(validateSync(query({ action: 'LOGIN' }))).toEqual([]);
    expect(validateSync(query({ action: 'NOPE' }))).toHaveLength(1);
  });
});
