import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { WebhookDispatcher } from '../infrastructure/webhook-dispatcher';
import { WebhooksService } from './webhooks.service';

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
  };
  const dispatcher = { enqueue: jest.fn().mockResolvedValue(undefined), deliver: jest.fn() };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const config = { get: (key: string) => ({ NODE_ENV: 'production' })[key] };
  const service = new WebhooksService(
    prisma as unknown as PrismaService,
    dispatcher as unknown as WebhookDispatcher,
    audit as unknown as AuditService,
    config as unknown as ConfigService,
  );
  return { service, prisma, dispatcher, audit };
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

  it('never lists the signing secret', async () => {
    const { service, prisma } = setup();
    prisma.webhookEndpoint.findMany.mockResolvedValueOnce([stored]);
    const [listed] = await service.list(user);
    expect(listed).not.toHaveProperty('secretKey');
    expect(JSON.stringify(listed)).not.toContain(stored.secretKey);
    expect(listed.secretPreview).toBe('whsec_0123••••');
  });

  it('rotates the secret, shows the new one once and audits it', async () => {
    const { service, prisma, audit } = setup([], stored);
    const rotated = await service.rotateSecret(user, 'wh-1');
    const saved = prisma.webhookEndpoint.update.mock.calls[0][0].data.secretKey as string;
    expect(rotated.secret).toBe(saved);
    expect(saved).not.toBe(stored.secretKey);
    expect(rotated).not.toHaveProperty('secretKey');
    expect(audit.record).toHaveBeenCalledWith(
      user,
      expect.objectContaining({ action: 'WEBHOOK_SECRET_ROTATED', resourceId: 'wh-1' }),
    );
  });

  it("hides another organization's endpoint", async () => {
    const { service } = setup();
    await expect(service.remove(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.logs(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.sendTest(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.rotateSecret(user, 'wh-other')).rejects.toBeInstanceOf(NotFoundException);
  });
});
