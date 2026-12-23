import { Secret } from 'otpauth';
import { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp, resetDatabase } from './helpers';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { changeAdmin } from '../src/operations/admin-access';

describe('Platform administrators', () => {
  let app: NestExpressApplication;
  let db: PrismaService;
  beforeAll(async () => {
    ({ app, prisma: db } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });
  it('needs a verified enrolled user, previews without changes and serializes competing operators', async () => {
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
    await expect(changeAdmin(db, 'first', a.id, keys, true)).rejects.toThrow('Ineligible');
    await db.user.updateMany({
      where: { id: { in: [a.id, b.id] } },
      data: { verifiedAt: new Date() },
    });
    await expect(changeAdmin(db, 'first', a.id, '{}', true)).rejects.toThrow('enrollment');
    expect(await changeAdmin(db, 'first', a.id, keys, false)).toBe('eligible');
    expect(await db.user.count({ where: { role: 'ADMIN' } })).toBe(0);
    const results = await Promise.allSettled([
      changeAdmin(db, 'first', a.id, keys, true),
      changeAdmin(db, 'first', b.id, keys, true),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const admins = await db.user.findMany({ where: { role: 'ADMIN' } });
    expect(admins).toHaveLength(1);
    expect(admins[0].sessionVersion).toBe(1);
    const logs = await db.auditLog.findMany({ where: { action: 'FIRST_ADMIN_PROVISIONED' } });
    expect(logs.map((e) => e.resourceId)).toEqual([admins[0].id]);
    await expect(changeAdmin(db, 'first', b.id, keys, true)).rejects.toThrow('Already provisioned');

    // One more, then back to one; the last one always stays.
    const [first] = admins;
    const second = first.id === a.id ? b : a;
    expect(await changeAdmin(db, 'add', second.id, keys, true)).toBe('done');
    await expect(changeAdmin(db, 'add', second.id, keys, true)).rejects.toThrow('Ineligible');
    expect(await changeAdmin(db, 'remove', first.id, keys, false)).toBe('eligible');
    expect(await changeAdmin(db, 'remove', first.id, '{}', true)).toBe('done');
    await expect(changeAdmin(db, 'remove', second.id, keys, true)).rejects.toThrow('No other');
    expect(await db.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } })).toEqual([
      { id: second.id },
    ]);
    const { sessionVersion } = await db.user.findUniqueOrThrow({ where: { id: first.id } });
    expect(sessionVersion).toBe(2);
    expect(await db.auditLog.count({ where: { action: { startsWith: 'ADMIN_' } } })).toBe(2);
  });
});
