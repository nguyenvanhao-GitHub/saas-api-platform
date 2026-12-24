import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { NotifierService } from '../../../shared/realtime/notifier.service';
import { SecretBox } from '../../../shared/utils/secret-box';
import { MAX_ATTEMPTS } from '../domain/webhook-events';
import { WebhookDispatcher } from '../infrastructure/webhook-dispatcher';
import { WebhooksService } from './webhooks.service';

const KEY = 'a'.repeat(64);
const user = { userId: 'u-1', orgId: 'org-1', email: 'dev@test' } as AuthUser;

const stored = {
  id: 'wh-1',
  organizationId: 'org-1',
  userId: 'u-1',
  targetUrl: 'https://93.184.216.34/hook',
  secretKey: 'whsec_0123456789abcdef',
  events: '*',
  status: 'ACTIVE',
  isDeleted: false,
};

function setup(
  endpoints: Array<{ id: string; events: string }> = [],
  owned: typeof stored | null = null,
) {
  const prisma = {
    webhookEndpoint: {
      findMany: jest.fn().mockResolvedValue(endpoints),
      findFirst: jest.fn().mockResolvedValue(owned),
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'wh-1', isDeleted: false, ...data }),
      ),
      update: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...stored, ...data }),
      ),
    },
    webhookOutbox: {
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      count: jest.fn().mockResolvedValue(0),
    },
    $transaction: (work: unknown) =>
      typeof work === 'function' ? work(prisma) : Promise.all(work as Promise<unknown>[]),
  };
  const dispatcher = { deliver: jest.fn() };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const notifier = {
    store: jest.fn().mockResolvedValue(undefined),
    announce: jest.fn(),
    memberOrOwner: jest.fn((_organizationId: string, userId: string) => Promise.resolve(userId)),
  };
  const settings: Record<string, string> = { NODE_ENV: 'production', DATA_ENCRYPTION_KEY: KEY };
  const config = { get: (key: string) => settings[key] };
  const service = new WebhooksService(
    prisma as unknown as PrismaService,
    dispatcher as unknown as WebhookDispatcher,
    audit as unknown as AuditService,
    notifier as unknown as NotifierService,
    config as unknown as ConfigService,
  );
  return { service, prisma, dispatcher, audit, notifier };
}

describe('WebhooksService', () => {
  describe('publish', () => {
    it('stores the event only for endpoints subscribed to it or to *', async () => {
      const { service, prisma, dispatcher } = setup([
        { id: 'a', events: 'invoice.paid' },
        { id: 'b', events: 'subscription.created' },
        { id: 'c', events: '*' },
      ]);
      const payload = { invoiceId: 'inv-1' };
      await expect(service.publish('org-1', 'invoice.paid', payload)).resolves.toBe(2);
      expect(prisma.webhookOutbox.createMany).toHaveBeenCalledWith({
        data: [
          { endpointId: 'a', eventType: 'invoice.paid', payload },
          { endpointId: 'c', eventType: 'invoice.paid', payload },
        ],
      });
      // Sending is the outbox worker's job, never the caller's.
      expect(dispatcher.deliver).not.toHaveBeenCalled();
    });

    it('only looks at active endpoints of that organization', async () => {
      const { service, prisma } = setup();
      await service.publish('org-9', 'invoice.paid', {});
      expect(prisma.webhookEndpoint.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { organizationId: 'org-9', status: 'ACTIVE', isDeleted: false },
        }),
      );
    });

    it('writes through the transaction of the business change when given one', async () => {
      const { service, prisma } = setup();
      const tx = {
        webhookEndpoint: { findMany: jest.fn().mockResolvedValue([{ id: 'a', events: '*' }]) },
        webhookOutbox: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      };
      await service.publish('org-1', 'invoice.paid', {}, tx as unknown as Prisma.TransactionClient);
      expect(tx.webhookOutbox.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.webhookEndpoint.findMany).not.toHaveBeenCalled();
      expect(prisma.webhookOutbox.createMany).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('refuses internal addresses (SSRF)', async () => {
      const { service, prisma } = setup();
      await expect(
        service.create(user, { targetUrl: 'https://169.254.169.254/latest', events: '*' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.webhookEndpoint.create).not.toHaveBeenCalled();
    });

    it('refuses plain http in production', async () => {
      const { service } = setup();
      await expect(
        service.create(user, { targetUrl: 'http://93.184.216.34/hook', events: '*' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('returns the signing secret once, and only a preview of it in the endpoint', async () => {
      const { service, audit } = setup();
      const created = await service.create(user, {
        targetUrl: 'https://93.184.216.34/hook',
        events: 'invoice.paid',
      });
      expect(created).toMatchObject({ organizationId: 'org-1', events: 'invoice.paid' });
      expect(created.secret).toMatch(/^whsec_/);
      expect(created.secretPreview).toBe(`${created.secret.slice(0, 10)}••••`);
      expect(created).not.toHaveProperty('secretKey');
      expect(audit.record).toHaveBeenCalledWith(
        user,
        expect.objectContaining({ action: 'WEBHOOK_CREATED' }),
      );
    });
  });

  it('lists each endpoint with its failed events and never with the signing secret', async () => {
    const { service, prisma } = setup();
    prisma.webhookEndpoint.findMany.mockResolvedValueOnce([stored]);
    prisma.webhookOutbox.groupBy.mockResolvedValueOnce([{ endpointId: 'wh-1', _count: 3 }]);
    const [listed] = await service.list(user);
    expect(listed).not.toHaveProperty('secretKey');
    expect(JSON.stringify(listed)).not.toContain(stored.secretKey);
    expect(listed).toMatchObject({ secretPreview: 'whsec_0123••••', failedEvents: 3 });
  });

  it('rotates the secret, shows the new one once and audits it', async () => {
    const { service, prisma, audit } = setup([], stored);
    const rotated = await service.rotateSecret(user, 'wh-1');
    const saved = prisma.webhookEndpoint.update.mock.calls[0][0].data.secretKey as string;
    // Encrypted in the database, readable only with the key.
    expect(saved).not.toContain(rotated.secret);
    expect(new SecretBox(KEY).open(saved)).toBe(rotated.secret);
    expect(rotated.secret).not.toBe(stored.secretKey);
    expect(rotated).not.toHaveProperty('secretKey');
    expect(audit.record).toHaveBeenCalledWith(
      user,
      expect.objectContaining({ action: 'WEBHOOK_SECRET_ROTATED', resourceId: 'wh-1' }),
    );
  });

  describe('changing an endpoint', () => {
    it('keeps the secret, and sends what waited while it was paused', async () => {
      const { service, prisma, audit } = setup([], { ...stored, status: 'PAUSED' });
      prisma.webhookEndpoint.update.mockResolvedValueOnce({ ...stored, status: 'ACTIVE' });
      const changed = await service.update(user, 'wh-1', { isActive: true });
      expect(prisma.webhookEndpoint.update.mock.calls[0][0].data).toEqual({
        targetUrl: undefined,
        events: undefined,
        status: 'ACTIVE',
        updatedBy: 'dev@test',
      });
      expect(changed).not.toHaveProperty('secret');
      expect(prisma.webhookOutbox.updateMany).toHaveBeenCalledWith({
        where: { endpointId: 'wh-1', sentAt: null, failedAt: null },
        data: { nextAttempt: expect.any(Date) },
      });
      expect(audit.record.mock.calls[0][1]).toMatchObject({
        action: 'WEBHOOK_UPDATED',
        description: 'https://93.184.216.34/hook * PAUSED -> https://93.184.216.34/hook * ACTIVE',
      });
    });

    it('refuses an internal address here too (SSRF)', async () => {
      const { service, prisma } = setup([], stored);
      await expect(
        service.update(user, 'wh-1', { targetUrl: 'https://10.0.0.8/hook' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.webhookEndpoint.update).not.toHaveBeenCalled();
    });

    it('drops the events of an endpoint that is deleted', async () => {
      const { service, prisma } = setup([], stored);
      await service.remove(user, 'wh-1');
      expect(prisma.webhookOutbox.deleteMany).toHaveBeenCalledWith({
        where: { endpointId: 'wh-1', sentAt: null },
      });
    });
  });

  describe('sending what waits in the outbox', () => {
    const event = {
      id: 'ev-1',
      endpointId: 'wh-1',
      eventType: 'invoice.paid',
      payload: { a: 1 },
      attempts: 0,
      createdAt: new Date('2026-12-01T00:00:00Z'),
    };
    /** Runs one pass and returns what was saved about the event afterwards. */
    const flush = async (
      all: ReturnType<typeof setup>,
      due = event,
      success: boolean | 'throws' = true,
    ) => {
      all.prisma.webhookOutbox.findMany.mockResolvedValueOnce([due]);
      if (success === 'throws') all.dispatcher.deliver.mockRejectedValueOnce(new Error('db down'));
      else all.dispatcher.deliver.mockResolvedValueOnce({ success });
      await all.service.flushOutbox();
      return all.prisma.webhookOutbox.updateMany.mock.calls[1]?.[0].data;
    };

    it('marks a delivered event, with the time it happened in the message', async () => {
      const all = setup([], stored);
      await expect(flush(all)).resolves.toEqual({ attempts: 1, sentAt: expect.any(Date) });
      expect(all.dispatcher.deliver.mock.calls[0][0]).toMatchObject({
        eventId: 'ev-1',
        occurredAt: event.createdAt,
      });
    });

    it.each([[false], ['throws' as const]])(
      'tries again later when it failed (%s)',
      async (how) => {
        const all = setup([], stored);
        const before = Date.now();
        const saved = await flush(all, { ...event, attempts: 2 }, how);
        expect(saved).toEqual({ attempts: 3, nextAttempt: expect.any(Date) });
        // The third failure waits five minutes.
        expect(saved.nextAttempt.getTime() - before).toBeGreaterThanOrEqual(5 * 60_000);
        expect(all.notifier.store).not.toHaveBeenCalled();
      },
    );

    it('gives up after the last attempt and tells the owner once per series', async () => {
      const last = { ...event, attempts: MAX_ATTEMPTS - 1 };
      const first = setup([], stored);
      await expect(flush(first, last, false)).resolves.toEqual({
        attempts: MAX_ATTEMPTS,
        failedAt: expect.any(Date),
      });
      expect(first.notifier.store.mock.calls[0].slice(0, 2)).toEqual([['u-1'], 'webhook_failed']);

      const second = setup([], stored);
      second.prisma.webhookOutbox.count.mockResolvedValue(4);
      await flush(second, last, false);
      expect(second.notifier.store).not.toHaveBeenCalled();
    });

    it('waits while the endpoint is paused, without using up an attempt', async () => {
      const all = setup([], { ...stored, status: 'PAUSED' });
      await expect(flush(all)).resolves.toEqual({ nextAttempt: expect.any(Date) });
      expect(all.dispatcher.deliver).not.toHaveBeenCalled();
    });

    it('leaves an event that another instance is sending', async () => {
      const all = setup([], stored);
      all.prisma.webhookOutbox.updateMany.mockResolvedValueOnce({ count: 0 });
      await flush(all);
      expect(all.dispatcher.deliver).not.toHaveBeenCalled();
    });
  });

  it('replays failed events only while the endpoint is active', async () => {
    const paused = setup([], { ...stored, status: 'PAUSED' });
    await expect(paused.service.replay(user, 'wh-1')).rejects.toBeInstanceOf(BadRequestException);
    const { service, prisma, audit } = setup([], stored);
    prisma.webhookOutbox.updateMany.mockResolvedValueOnce({ count: 3 });
    await expect(service.replay(user, 'wh-1')).resolves.toBe(3);
    expect(prisma.webhookOutbox.updateMany).toHaveBeenCalledWith({
      where: { id: undefined, endpointId: 'wh-1', failedAt: { not: null } },
      data: { attempts: 0, failedAt: null, nextAttempt: expect.any(Date) },
    });
    expect(audit.record.mock.calls[0][1]).toMatchObject({ description: '3 events' });
    prisma.webhookOutbox.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.replay(user, 'wh-1', 'ev-1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it("hides another organization's endpoint", async () => {
    const { service } = setup();
    await expect(service.remove(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.logs(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.sendTest(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.rotateSecret(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
  });
});
