/* eslint-disable no-console -- CLI script: console output is the interface */
import { PrismaPg } from '@prisma/adapter-pg';
import { MemberRole, MemberStatus, PrismaClient, User, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';

if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding disabled in production');

/**
 * Local demo data. Running this again resets the demo passwords.
 *
 *   admin@saas-platform.com  platform admin                    SEED_ADMIN_PASSWORD
 *   dev@saas-platform.com    owner of the "acme" organization  SEED_DEV_PASSWORD
 *   viewer@saas-platform.com read-only member of "acme"        SEED_VIEWER_PASSWORD
 *
 * Locally the passwords default to Admin@123456, Dev@123456 and Viewer@123456.
 * Production mode rejects the seed before connecting to the database.
 */
const prisma = new PrismaClient({
  // UTC for the reason given in src/shared/prisma/pg-adapter.ts, which this build cannot import.
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
    options: '-c timezone=UTC',
  }),
});
const SAMPLE_UPSTREAM_URL = (process.env.SAMPLE_UPSTREAM_URL ?? 'http://localhost:4000').replace(
  /\/$/,
  '',
);

function seedPassword(name: string, developmentDefault: string): string {
  return process.env[name] || developmentDefault;
}

async function upsertUser(
  email: string,
  password: string,
  fullName: string,
  role: UserRole,
): Promise<User> {
  const passwordHash = await bcrypt.hash(password, 12);
  return prisma.user.upsert({
    where: { email },
    update: { passwordHash, role, status: 'ACTIVE', isDeleted: false },
    create: { email, passwordHash, fullName, role, createdBy: 'SEED' },
  });
}

async function upsertOrganization(slug: string, name: string, owner: User) {
  const org = await prisma.organization.upsert({
    where: { slug },
    update: { name, isDeleted: false },
    create: { slug, name, ownerId: owner.id, createdBy: 'SEED' },
  });
  await upsertMember(org.id, owner, MemberRole.OWNER);
  return org;
}

async function upsertMember(organizationId: string, user: User, role: MemberRole) {
  await prisma.teamMember.upsert({
    where: { organizationId_invitedEmail: { organizationId, invitedEmail: user.email } },
    update: { userId: user.id, role, status: MemberStatus.ACTIVE, isDeleted: false },
    create: {
      organizationId,
      userId: user.id,
      invitedEmail: user.email,
      role,
      status: MemberStatus.ACTIVE,
    },
  });
}

async function main() {
  const admin = await upsertUser(
    'admin@saas-platform.com',
    seedPassword('SEED_ADMIN_PASSWORD', 'Admin@123456'),
    'Platform Administrator',
    UserRole.ADMIN,
  );
  const dev = await upsertUser(
    'dev@saas-platform.com',
    seedPassword('SEED_DEV_PASSWORD', 'Dev@123456'),
    'Nguyễn Văn Dev',
    UserRole.USER,
  );
  const viewer = await upsertUser(
    'viewer@saas-platform.com',
    process.env.SEED_VIEWER_PASSWORD ?? 'Viewer@123456',
    'Trần Thị Viewer',
    UserRole.USER,
  );

  await upsertOrganization('platform-ops', 'Platform Operations', admin);
  const acme = await upsertOrganization('acme', 'Acme Fintech', dev);
  await upsertMember(acme.id, viewer, MemberRole.VIEWER);

  // Two upstream APIs served by services/sample-upstream.
  const fx = await prisma.upstreamApi.upsert({
    where: { organizationId_slug: { organizationId: acme.id, slug: 'fx-rates' } },
    update: { baseUrl: `${SAMPLE_UPSTREAM_URL}/fx`, isActive: true, isDeleted: false },
    create: {
      organizationId: acme.id,
      slug: 'fx-rates',
      name: 'Tỷ giá ngoại tệ',
      description: 'VND exchange rates and currency conversion',
      baseUrl: `${SAMPLE_UPSTREAM_URL}/fx`,
      cacheTtlSeconds: 30,
      rateLimitPerMinute: 600,
      createdBy: 'SEED',
    },
  });
  const crm = await prisma.upstreamApi.upsert({
    where: { organizationId_slug: { organizationId: acme.id, slug: 'crm' } },
    update: { baseUrl: `${SAMPLE_UPSTREAM_URL}/crm`, isActive: true, isDeleted: false },
    create: {
      organizationId: acme.id,
      slug: 'crm',
      name: 'Customer directory',
      description: 'Customer records containing personal data (masked by policy)',
      baseUrl: `${SAMPLE_UPSTREAM_URL}/crm`,
      timeoutMs: 3000,
      rateLimitPerMinute: 300,
      createdBy: 'SEED',
    },
  });
  await prisma.upstreamApi.upsert({
    where: { organizationId_slug: { organizationId: acme.id, slug: 'lab' } },
    update: { baseUrl: `${SAMPLE_UPSTREAM_URL}/lab`, isActive: true, isDeleted: false },
    create: {
      organizationId: acme.id,
      slug: 'lab',
      name: 'Failure lab',
      description: 'Slow and failing endpoints to demo timeouts and the circuit breaker',
      baseUrl: `${SAMPLE_UPSTREAM_URL}/lab`,
      timeoutMs: 1500,
      createdBy: 'SEED',
    },
  });
  if ((await prisma.endpointPolicy.count({ where: { upstreamApiId: crm.id } })) === 0) {
    await prisma.endpointPolicy.create({
      data: {
        organizationId: acme.id,
        upstreamApiId: crm.id,
        endpointPath: '/customers/**',
        httpMethod: '*',
        isPiiMaskingEnabled: true,
      },
    });
  }

  // A demo API key. Only its hash is stored; the plaintext is printed once here.
  let demoKey: string | null = null;
  if ((await prisma.apiKey.count({ where: { organizationId: acme.id, isDeleted: false } })) === 0) {
    demoKey = process.env.DEMO_API_KEY ?? `sk_live_${randomBytes(24).toString('base64url')}`;
    if (!/^sk_live_[A-Za-z0-9_-]{32}$/.test(demoKey)) {
      throw new Error(
        'DEMO_API_KEY must look like sk_live_ followed by 32 characters [A-Za-z0-9_-]',
      );
    }
    await prisma.apiKey.create({
      data: {
        organizationId: acme.id,
        userId: dev.id,
        keyName: 'Demo key',
        keyPrefix: demoKey.slice(0, 12),
        keyHash: createHash('sha256').update(demoKey).digest('hex'),
        rateLimitPerMinute: 120,
        createdBy: 'SEED',
      },
    });
  }

  // Billing catalogue.
  const products = [
    {
      code: 'STARTER',
      name: 'Starter',
      description: '1,000 free requests a month, then $0.005 each',
      basePrice: 0,
      planType: 'METERED',
      rateLimitPerMinute: 60,
    },
    {
      code: 'GROWTH',
      name: 'Growth',
      description: 'Tiered pricing, priority support',
      basePrice: 49,
      planType: 'TIERED',
      rateLimitPerMinute: 600,
    },
    {
      code: 'ENTERPRISE',
      name: 'Enterprise',
      description: 'Fixed monthly price, custom limits',
      basePrice: 299,
      planType: 'FIXED',
      rateLimitPerMinute: 6000,
    },
  ];
  for (const product of products) {
    const { code } = product;
    const existing = await prisma.apiProduct.findFirst({ where: { code, isDeleted: false } });
    if (existing) await prisma.apiProduct.update({ where: { id: existing.id }, data: product });
    else await prisma.apiProduct.create({ data: product });
  }
  const growth = await prisma.apiProduct.findFirstOrThrow({
    where: { code: 'GROWTH', isDeleted: false },
  });
  // Invoices cover the last closed month, so the demo plan has to be older than this month.
  const now = new Date();
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const held = await prisma.subscription.findFirst({
    where: { organizationId: acme.id, status: 'ACTIVE', isDeleted: false },
  });
  if (held) {
    await prisma.subscription.update({ where: { id: held.id }, data: { createdAt: lastMonth } });
  } else {
    await prisma.subscription.create({
      data: {
        organizationId: acme.id,
        userId: dev.id,
        productId: growth.id,
        basePrice: growth.basePrice,
        planType: growth.planType,
        rateLimitPerMinute: growth.rateLimitPerMinute,
        createdAt: lastMonth,
      },
    });
  }
  if (!(await prisma.coupon.findFirst({ where: { code: 'WELCOME50', isDeleted: false } }))) {
    await prisma.coupon.create({
      data: {
        code: 'WELCOME50',
        discountType: 'PERCENTAGE',
        discountValue: 50,
        maxUses: 1000,
        expiresAt: new Date('2027-12-31T23:59:59Z'),
      },
    });
  }

  console.log('Seed completed.');
  console.log(`  Gateway routes: /gw/acme/${fx.slug}/rates  and  /gw/acme/${crm.slug}/customers/1`);
  if (demoKey) {
    console.log(`  Demo API key (shown once, store it now): ${demoKey}`);
  } else {
    console.log('  Demo API key already exists (create a new one in the console if you lost it).');
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
