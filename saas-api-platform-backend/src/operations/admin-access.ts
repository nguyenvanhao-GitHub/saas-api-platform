import { PrismaClient } from '@prisma/client';
import { adminKeys } from '../shared/auth/admin-mfa';
import { pgAdapter } from '../shared/prisma/pg-adapter';

/** `first` works only while there is no administrator, the others only while there is one. */
const STEPS = ['first', 'add', 'remove'] as const;
export type AdminStep = (typeof STEPS)[number];

/**
 * Gives or takes the platform administrator role. There is no HTTP way to do this: it
 * needs the server and the database. A new administrator must have confirmed their
 * email and be enrolled in ADMIN_TOTP_SECRETS. Their sessions end either way.
 */
export async function changeAdmin(
  db: PrismaClient,
  step: AdminStep,
  id: string,
  keys: string,
  apply: boolean,
): Promise<'eligible' | 'done'> {
  if (step !== 'remove' && !Object.prototype.hasOwnProperty.call(adminKeys(keys), id))
    throw new Error('Missing enrollment');
  return db.$transaction(async (tx) => {
    // Serialize concurrent operators, even if they choose different users.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(786447, 1)`;
    const others = await tx.user.count({
      where: { role: 'ADMIN', status: 'ACTIVE', isDeleted: false, id: { not: id } },
    });
    if (step === 'first' && (await tx.user.count({ where: { role: 'ADMIN' } })))
      throw new Error('Already provisioned');
    if (step !== 'first' && others === 0) throw new Error('No other administrator');
    const where =
      step === 'remove'
        ? { id, role: 'ADMIN' as const }
        : {
            id,
            role: 'USER' as const,
            status: 'ACTIVE' as const,
            isDeleted: false,
            verifiedAt: { not: null },
          };
    const account = await tx.user.findFirst({ where, select: { email: true } });
    if (!account) throw new Error('Ineligible account');
    if (!apply) return 'eligible';
    const result = await tx.user.updateMany({
      where,
      data: { role: step === 'remove' ? 'USER' : 'ADMIN', sessionVersion: { increment: 1 } },
    });
    if (result.count !== 1) throw new Error('Account changed');
    await tx.auditLog.create({
      data: {
        action: { first: 'FIRST_ADMIN_PROVISIONED', add: 'ADMIN_GRANTED', remove: 'ADMIN_REVOKED' }[
          step
        ],
        resourceType: 'USER',
        resourceId: id,
        description: `Operator command: ${account.email}`,
      },
    });
    return 'done';
  });
}

async function main() {
  const [step, id, option, ...extra] = process.argv.slice(2);
  if (
    !process.env.DATABASE_URL ||
    !id ||
    extra.length ||
    !STEPS.includes(step as AdminStep) ||
    !['--check', '--apply'].includes(option)
  )
    throw new Error('Invalid arguments');
  const db = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL, 1) });
  try {
    const keys = process.env.ADMIN_TOTP_SECRETS ?? '{}';
    const outcome = await changeAdmin(db, step as AdminStep, id, keys, option === '--apply');
    process.stdout.write(outcome + '\n');
  } finally {
    await db.$disconnect();
  }
}

if (require.main === module) {
  main().catch(() => {
    console.error(
      'Nothing changed. Use: admin-access.js first|add|remove USER_UUID --check|--apply. ' +
        'Check the UUID, the confirmed email, the TOTP enrollment, the other administrators and DB access.',
    );
    process.exitCode = 1;
  });
}
