import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { UsersService } from './users.service';

const admin = { userId: 'admin-1', email: 'admin@test.local', orgId: 'org-1' } as AuthUser;

function setup(user: Record<string, unknown> | null, changed = 1) {
  const row = user && { id: 'u-1', email: 'dev@test.local', role: 'USER', isDeleted: false };
  const db = {
    user: {
      findUnique: jest.fn().mockResolvedValue(row && { ...row, passwordHash: 'x', ...user }),
      updateMany: jest.fn().mockResolvedValue({ count: changed }),
    },
  };
  const prisma = {
    ...db,
    $transaction: jest.fn((work: (tx: typeof db) => Promise<unknown>) => work(db)),
  };
  const audit = { record: jest.fn() };
  const service = new UsersService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );
  return { service, db, audit };
}

describe('UsersService.getProfile', () => {
  it('sends what describes the account and nothing else of the row', async () => {
    const shown = { fullName: 'Dev', status: UserStatus.ACTIVE, createdAt: new Date() };
    const { service } = setup({ ...shown, sessionVersion: 3, updatedBy: admin.email });
    await expect(service.getProfile({ userId: 'u-1' } as AuthUser)).resolves.toEqual({
      ...shown,
      id: 'u-1',
      email: 'dev@test.local',
      role: 'USER',
    });
  });
});

describe('UsersService.setStatus', () => {
  it.each([
    [UserStatus.LOCKED, 'USER_LOCKED'],
    [UserStatus.ACTIVE, 'USER_UNLOCKED'],
  ])('%s ends the sessions and leaves an audit entry', async (status, action) => {
    const { service, db, audit } = setup({});
    await service.setStatus(admin, 'u-1', status);
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u-1', status: { not: status } },
      data: { status, sessionVersion: { increment: 1 }, updatedBy: admin.email },
    });
    expect(audit.record).toHaveBeenCalledWith(
      admin,
      expect.objectContaining({ action, resourceId: 'u-1', description: 'dev@test.local' }),
      db,
    );
  });

  it('records nothing when the account already has that status', async () => {
    const { service, audit } = setup({}, 0);
    await service.setStatus(admin, 'u-1', UserStatus.LOCKED);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('refuses to lock an administrator, whoever asks', async () => {
    const { service, db } = setup({ role: 'ADMIN' });
    await expect(service.setStatus(admin, 'u-1', UserStatus.LOCKED)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it('answers 404 for an account that does not exist', async () => {
    const { service } = setup(null);
    await expect(service.setStatus(admin, 'u-1', UserStatus.LOCKED)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
