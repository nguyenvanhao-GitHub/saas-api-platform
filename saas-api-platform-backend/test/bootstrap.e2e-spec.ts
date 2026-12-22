import { Secret } from 'otpauth';
import { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp, resetDatabase } from './helpers';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { firstAdmin } from '../src/operations/first-admin';

describe('First platform administrator', () => {
  let app: NestExpressApplication;
  let db: PrismaService;
  beforeAll(async () => {
    ({ app, prisma: db } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });
  it('requires a verified enrolled user, previews without changes and serializes competing operators', async () => {
    await resetDatabase(db);
    const create = (name: string) =>
      db.user.create({
        data: { email: name + '@example.test', fullName: name, passwordHash: 'unused' },
      });
    const a = await create('one');
    const b = await create('two');
    const keys = JSON.stringify({
      [a.id]: new Secret({ size: 20 }).base32,
      [b.id]: new Secret({ size: 20 }).base32,
    });
    await expect(firstAdmin(db, a.id, keys, true)).rejects.toThrow('Ineligible');
    await db.user.updateMany({
      where: { id: { in: [a.id, b.id] } },
      data: { verifiedAt: new Date() },
    });
    await expect(firstAdmin(db, a.id, '{}', true)).rejects.toThrow('enrollment');
    expect(await firstAdmin(db, a.id, keys, false)).toBe('eligible');
    expect(await db.user.count({ where: { role: 'ADMIN' } })).toBe(0);
    const results = await Promise.allSettled([
      firstAdmin(db, a.id, keys, true),
      firstAdmin(db, b.id, keys, true),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const admins = await db.user.findMany({ where: { role: 'ADMIN' } });
    expect(admins).toHaveLength(1);
    expect(admins[0].sessionVersion).toBe(1);
    const logs = await db.auditLog.findMany({ where: { action: 'FIRST_ADMIN_PROVISIONED' } });
    expect(logs.map((e) => e.resourceId)).toEqual([admins[0].id]);
    await expect(firstAdmin(db, b.id, keys, true)).rejects.toThrow('Already provisioned');
  });
});
