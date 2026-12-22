import { PrismaClient } from '@prisma/client';
import { adminKeys } from '../shared/auth/admin-mfa';
import { pgAdapter } from '../shared/prisma/pg-adapter';

export async function firstAdmin(db: PrismaClient, id: string, keys: string, apply: boolean) {
  if (!Object.prototype.hasOwnProperty.call(adminKeys(keys), id))
    throw new Error('Missing enrollment');
  return db.$transaction(async (tx) => {
    // Serialize concurrent operators, even if they choose different users.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(786447, 1)`;
    if (await tx.user.count({ where: { role: 'ADMIN' } })) throw new Error('Already provisioned');
    const where = {
      id,
      role: 'USER' as const,
      status: 'ACTIVE' as const,
      isDeleted: false,
      verifiedAt: { not: null },
    };
    if (!(await tx.user.findFirst({ where, select: { id: true } })))
      throw new Error('Ineligible account');
    if (!apply) return 'eligible';
    const result = await tx.user.updateMany({
      where,
      data: { role: 'ADMIN', sessionVersion: { increment: 1 } },
    });
    if (result.count !== 1) throw new Error('Account changed');
    await tx.auditLog.create({
      data: {
        action: 'FIRST_ADMIN_PROVISIONED',
        resourceType: 'USER',
        resourceId: id,
        description: 'Operator command, approved verified account',
      },
    });
    return 'provisioned';
  });
}

async function main() {
  const [id, option, ...extra] = process.argv.slice(2);
  if (!process.env.DATABASE_URL || !id || extra.length || !['--check', '--apply'].includes(option))
    throw new Error('Invalid arguments');
  const db = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL, 1) });
  try {
    const outcome = await firstAdmin(
      db,
      id,
      process.env.ADMIN_TOTP_SECRETS ?? '{}',
      option === '--apply',
    );
    process.stdout.write(outcome + '\n');
  } finally {
    await db.$disconnect();
  }
}

if (require.main === module) {
  main().catch(() => {
    console.error(
      'First administrator not provisioned. Check UUID, --check/--apply, account verification, TOTP enrollment, existing administrators and DB access.',
    );
    process.exitCode = 1;
  });
}
