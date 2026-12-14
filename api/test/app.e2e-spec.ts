import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { User, UserRole } from '../src/auth/schemas/user.schema';
import { JwtStrategy } from '../src/auth/strategies/jwt.strategy';
import { RedisCacheService } from '../src/cache/redis-cache.service';
import { EventsGateway } from '../src/events/events.gateway';
import { HealthController } from '../src/health.controller';
import { Ticket, TicketStatus } from '../src/tickets/schemas/ticket.schema';
import { TicketsController } from '../src/tickets/tickets.controller';
import { TicketsService } from '../src/tickets/tickets.service';

function createInMemoryUserModel() {
  const users: any[] = [];
  return {
    findOne: (query: any) => {
      const found = users.find((u) => u.email === query.email) || null;
      return Object.assign(Promise.resolve(found), {
        lean: () => Promise.resolve(found),
      });
    },
    create: async (doc: any) => {
      const record = { _id: `u_${users.length + 1}`, ...doc };
      users.push(record);
      return record;
    },
  };
}

function createInMemoryTicketModel() {
  const tickets: any[] = [];
  return {
    create: async (doc: any) => {
      const record = {
        _id: `t_${tickets.length + 1}`,
        createdAt: new Date().toISOString(),
        ...doc,
      };
      tickets.push(record);
      return { ...record, toObject: () => ({ ...record }) };
    },
    find: (filter: any = {}) => {
      const filtered = tickets.filter((t) => {
        if (filter.status && t.status !== filter.status) return false;
        if (filter.priority && t.priority !== filter.priority) return false;
        return true;
      });
      return {
        sort: () => ({
          skip: (s: number) => ({
            limit: (l: number) => ({
              lean: async () => filtered.slice(s, s + l),
            }),
          }),
        }),
      };
    },
    countDocuments: async (filter: any = {}) =>
      tickets.filter((t) => {
        if (filter.status && t.status !== filter.status) return false;
        if (filter.priority && t.priority !== filter.priority) return false;
        return true;
      }).length,
    aggregate: async () => {
      const counts = new Map<string, number>();
      for (const t of tickets) {
        counts.set(t.status, (counts.get(t.status) || 0) + 1);
      }
      return Array.from(counts.entries()).map(([_id, count]) => ({
        _id,
        count,
      }));
    },
    findByIdAndUpdate: (id: string, update: any) => {
      const idx = tickets.findIndex((t) => t._id === id);
      const updated =
        idx >= 0 ? Object.assign(tickets[idx], update.$set) : null;
      return { lean: async () => (updated ? { ...updated } : null) };
    },
    findByIdAndDelete: (id: string) => {
      const idx = tickets.findIndex((t) => t._id === id);
      const removed = idx >= 0 ? tickets.splice(idx, 1)[0] : null;
      return { lean: async () => removed };
    },
  };
}

describe('SaaS API Platform (E2E)', () => {
  let app: INestApplication;
  const mockEvents = {
    emitTicketCreated: jest.fn(),
    emitTicketUpdated: jest.fn(),
    emitTicketDeleted: jest.fn(),
  };

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PassportModule,
        JwtModule.register({
          secret: 'dev-jwt-secret',
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [HealthController, AuthController, TicketsController],
      providers: [
        AuthService,
        JwtStrategy,
        TicketsService,
        RedisCacheService,
        { provide: EventsGateway, useValue: mockEvents },
        { provide: getModelToken(User.name), useValue: createInMemoryUserModel() },
        {
          provide: getModelToken(Ticket.name),
          useValue: createInMemoryTicketModel(),
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health returns ok', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/tickets rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/tickets').expect(401);
  });

  it('completes full Auth -> Create -> Cache Hit -> Update -> RBAC Delete flow', async () => {
    const userReg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: 'user@example.com',
        password: 'Password123!',
        fullName: 'Standard User',
        role: UserRole.USER,
      })
      .expect(201);

    const userToken = userReg.body.accessToken;
    expect(userToken).toBeDefined();

    const adminReg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: 'admin@example.com',
        password: 'Password123!',
        fullName: 'Admin User',
        role: UserRole.ADMIN,
      })
      .expect(201);
    const adminToken = adminReg.body.accessToken;

    const created = await request(app.getHttpServer())
      .post('/api/tickets')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Printer offline on floor 3',
        description: 'Cannot print invoices from accounting PC',
        priority: 'HIGH',
        category: 'HARDWARE',
      })
      .expect(201);

    const ticketId = created.body._id;
    expect(mockEvents.emitTicketCreated).toHaveBeenCalledTimes(1);

    const firstList = await request(app.getHttpServer())
      .get('/api/tickets')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
    expect(firstList.body.cached).toBe(false);
    expect(firstList.body.items).toHaveLength(1);

    const secondList = await request(app.getHttpServer())
      .get('/api/tickets')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
    expect(secondList.body.cached).toBe(true);

    await request(app.getHttpServer())
      .patch(`/api/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: TicketStatus.IN_PROGRESS, assignee: 'admin@example.com' })
      .expect(200);
    expect(mockEvents.emitTicketUpdated).toHaveBeenCalledTimes(1);

    await request(app.getHttpServer())
      .delete(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(mockEvents.emitTicketDeleted).toHaveBeenCalledWith(ticketId);
  });
});
