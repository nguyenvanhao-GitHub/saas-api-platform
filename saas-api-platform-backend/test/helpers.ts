import { NestExpressApplication } from '@nestjs/platform-express';
import { assertTestDatabase } from './database-safety';
import { Test } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { closedBillingPeriod } from '../src/modules/billing/domain/pricing.rules';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { checkContract } from './contract-check';

export async function createTestApp(): Promise<{
  app: NestExpressApplication;
  prisma: PrismaService;
}> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
  configureApp(app);
  checkContract(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

/** Empties every table (except the migration history) between suites. */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  const [db] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database()::text AS name`;
  if (!db) throw new Error('Cannot identify test database');
  assertTestDatabase(new URL(process.env.DATABASE_URL!), db.name);
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename::text AS tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

/** Invoices cover the last closed month, so a plan bought "now" has nothing to bill yet. */
export async function subscribedLastMonth(prisma: PrismaService, organizationId?: string) {
  await prisma.subscription.updateMany({
    where: { organizationId },
    data: { createdAt: closedBillingPeriod().start },
  });
}

export async function registerAndLogin(
  app: NestExpressApplication,
  email: string,
  password = 'Secret123',
): Promise<string> {
  await request(app.getHttpServer())
    .post('/api/v1/auth/register')
    .send({ email, password, fullName: 'Test User' })
    .expect(201);
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password })
    .expect(200);
  return res.body.data.accessToken as string;
}

export async function createAdminAndLogin(
  app: NestExpressApplication,
  prisma: PrismaService,
  email = 'admin@test.local',
): Promise<string> {
  await prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash('Admin1234', 4),
      fullName: 'Admin',
      role: UserRole.ADMIN,
    },
  });
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password: 'Admin1234' })
    .expect(200);
  return res.body.data.accessToken as string;
}
