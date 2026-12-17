import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { WebhookDispatcher } from '../infrastructure/webhook-dispatcher';
import { WebhooksService } from './webhooks.service';

const user = { userId: 'u-1', email: 'dev@test' } as AuthUser;

function setup(endpoints: Array<{ id: string; events: string }> = []) {
  const prisma = {
    webhookEndpoint: {
      findMany: jest.fn().mockResolvedValue(endpoints),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'wh-1', ...data }),
      ),
      update: jest.fn(),
    },
  };
  const dispatcher = { enqueue: jest.fn().mockResolvedValue(undefined), deliver: jest.fn() };
  const config = { get: (key: string) => ({ NODE_ENV: 'production' })[key] };
  const service = new WebhooksService(
    prisma as unknown as PrismaService,
    dispatcher as unknown as WebhookDispatcher,
    config as unknown as ConfigService,
  );
  return { service, prisma, dispatcher };
}

describe('WebhooksService', () => {
  beforeAll(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined));

  describe('publish', () => {
    it('queues the event only for endpoints subscribed to it or to *', async () => {
      const { service, dispatcher } = setup([
        { id: 'a', events: 'invoice.paid' },
        { id: 'b', events: 'subscription.created' },
        { id: 'c', events: '*' },
      ]);
      const queued = await service.publish('u-1', 'invoice.paid', { invoiceId: 'inv-1' });
      expect(queued).toBe(2);
      expect(dispatcher.enqueue.mock.calls.map(([job]) => job.endpointId)).toEqual(['a', 'c']);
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

    it('never fails the business operation when the queue is down', async () => {
      const { service, dispatcher } = setup([{ id: 'a', events: '*' }]);
      dispatcher.enqueue.mockRejectedValueOnce(new Error('redis down'));
      await expect(service.publish('u-1', 'invoice.paid', {})).resolves.toBe(1);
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

    it('generates a signing secret for a public https endpoint', async () => {
      const { service } = setup();
      const created = await service.create(user, {
        targetUrl: 'https://93.184.216.34/hook',
        events: 'invoice.paid',
      });
      expect(created).toMatchObject({ userId: 'u-1', events: 'invoice.paid' });
      expect(String(created.secretKey)).toMatch(/^whsec_/);
    });
  });

  it("hides another user's endpoint", async () => {
    const { service } = setup();
    await expect(service.remove(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.logs(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.sendTest(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
  });
});
