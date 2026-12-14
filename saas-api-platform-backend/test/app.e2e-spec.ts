import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { AppModule } from '../src/app.module';
import { GatewayEventsGateway } from '../src/core/events/gateway-events.gateway';
import { AllExceptionsFilter } from '../src/core/http/all-exceptions.filter';
import { PrismaService } from '../src/core/prisma/prisma.service';

function createInMemoryPrisma() {
  const users: any[] = [];
  const apiKeys: any[] = [];
  const auditLogs: any[] = [];
  const traces: any[] = [];
  const supportTickets: any[] = [];
  const coupons: any[] = [
    {
      id: uuidv4(),
      code: 'WELCOME50',
      discountType: 'PERCENTAGE',
      discountValue: 50,
      status: 'ACTIVE',
      isDeleted: false,
    },
  ];

  return {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    user: {
      findUnique: async ({ where }: any) =>
        users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) ||
        null,
      findFirst: async ({ where }: any) =>
        users.find((u) => (!where.apiKey || u.apiKey === where.apiKey) && !u.isDeleted) ||
        null,
      create: async ({ data }: any) => {
        const rec = {
          id: uuidv4(),
          createdAt: new Date(),
          updatedAt: new Date(),
          isDeleted: false,
          ...data,
        };
        users.push(rec);
        return rec;
      },
    },
    apiKey: {
      findFirst: async ({ where }: any) =>
        apiKeys.find((k) => k.apiKey === where.apiKey && !k.isDeleted) || null,
      create: async ({ data }: any) => {
        const rec = {
          id: uuidv4(),
          createdAt: new Date(),
          updatedAt: new Date(),
          isDeleted: false,
          ...data,
        };
        apiKeys.push(rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const item = apiKeys.find((k) => k.id === where.id);
        return Object.assign(item, data);
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        const rec = { id: uuidv4(), createdAt: new Date(), ...data };
        auditLogs.push(rec);
        return rec;
      },
    },
    requestTrace: {
      create: async ({ data }: any) => {
        const rec = { id: uuidv4(), timestamp: new Date(), ...data };
        traces.push(rec);
        return rec;
      },
      findMany: async () => [...traces].reverse(),
      findFirst: async ({ where }: any) =>
        traces.find((t) => t.traceId === where.traceId) || null,
    },
    coupon: {
      findFirst: async ({ where }: any) =>
        coupons.find((c) => c.code === where.code && !c.isDeleted) || null,
    },
    supportTicket: {
      create: async ({ data }: any) => {
        const rec = {
          id: uuidv4(),
          createdAt: new Date(),
          updatedAt: new Date(),
          isDeleted: false,
          assigneeEmail: null,
          firstRespondedAt: null,
          resolvedAt: null,
          slaBreached: false,
          comments: [],
          ...data,
        };
        supportTickets.push(rec);
        return rec;
      },
      findFirst: async ({ where }: any) =>
        supportTickets.find((t) => t.id === where.id && !t.isDeleted) || null,
      findMany: async () => [...supportTickets].reverse(),
      count: async () => supportTickets.length,
      update: async ({ where, data }: any) => {
        const item = supportTickets.find((t) => t.id === where.id);
        return Object.assign(item, data, { updatedAt: new Date() });
      },
      groupBy: async () => [
        { status: 'OPEN', _count: { _all: supportTickets.length } },
      ],
    },
  };
}

describe('SaaS API Platform Backend (E2E)', () => {
  let app: INestApplication;
  const mockGateway = {
    emitGatewayLog: jest.fn(),
    emitNotification: jest.fn(),
  };

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(createInMemoryPrisma())
      .overrideProvider(GatewayEventsGateway)
      .useValue(mockGateway)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health and /api/v1/public/status return UP', async () => {
    const health = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);
    expect(health.body.code).toBe(1000);
    expect(health.body.data.status).toBe('UP');

    const status = await request(app.getHttpServer())
      .get('/api/v1/public/status')
      .expect(200);
    expect(status.body.data.overallStatus).toBe('ALL_SYSTEMS_OPERATIONAL');
  });

  it('executes Register -> Profile -> Gateway Metering -> PII Mask -> SDK -> Logout Revocation', async () => {
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'dev.e2e@saas-platform.com',
        password: 'Password123!',
        fullName: 'E2E Developer',
      })
      .expect(201);

    const { accessToken, apiKey } = reg.body.data;
    expect(accessToken).toBeDefined();
    expect(apiKey.startsWith('sk_live_')).toBe(true);

    const me = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(me.body.data.email).toBe('dev.e2e@saas-platform.com');

    const gw = await request(app.getHttpServer())
      .post('/api/v1/gateway/execute?endpoint=/api/v1/business/tax-lookup')
      .set('X-API-KEY', apiKey)
      .expect(200);
    expect(gw.headers['x-ratelimit-limit']).toBe('60');
    expect(gw.body.data.data.taxCode).toBe('0108999888');
    expect(mockGateway.emitGatewayLog).toHaveBeenCalled();

    const mongoStats = await request(app.getHttpServer())
      .get('/api/v1/analytics/mongo-summary')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(mongoStats.body.data.byEndpoint[0].endpoint).toBe(
      '/api/v1/business/tax-lookup',
    );

    const pii = await request(app.getHttpServer())
      .post('/api/v1/endpoint-policies/mask-preview')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ payload: 'Email dev.e2e@saas-platform.com card 4111-2222-3333-4444' })
      .expect(201);
    expect(pii.body.masked).toContain('de***@saas-platform.com');
    expect(pii.body.masked).toContain('****-****-****-4444');

    const sdk = await request(app.getHttpServer())
      .get('/api/v1/sdk/generate?language=typescript')
      .expect(200);
    expect(sdk.body.filename).toBe('saas-client.ts');

    // Clean Architecture Support Ticket + SLA Workflow
    const ticketRes = await request(app.getHttpServer())
      .post('/api/v1/support-tickets')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Increase burst rate limit for production key',
        description: 'We need 200 req/min during billing peaks.',
        priority: 'HIGH',
        category: 'API_GATEWAY',
      })
      .expect(201);
    const ticketId = ticketRes.body.data.id;
    expect(ticketRes.body.data.slaResolutionDueAt).toBeDefined();

    const transRes = await request(app.getHttpServer())
      .patch(`/api/v1/support-tickets/${ticketId}/transition`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ status: 'IN_PROGRESS', assigneeEmail: 'admin@saas-platform.com' })
      .expect(200);
    expect(transRes.body.data.status).toBe('IN_PROGRESS');

    // Clean Architecture Billing Engine Quote with Coupon + VAT
    const quoteRes = await request(app.getHttpServer())
      .post('/api/v1/billing/quote')
      .send({
        planType: 'TIERED',
        basePriceUsd: 50,
        requestsUsed: 15000,
        couponCode: 'WELCOME50',
      })
      .expect(200);
    expect(quoteRes.body.data.discountUsd).toBe(55);
    expect(quoteRes.body.data.totalUsd).toBe(60.5);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);
  });
});
