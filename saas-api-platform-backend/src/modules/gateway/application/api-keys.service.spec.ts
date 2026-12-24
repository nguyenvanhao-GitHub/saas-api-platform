import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ApiKeyRules } from '../domain/api-key.rules';
import { GatewayConfigRepository } from '../infrastructure/gateway-config.repository';
import { ApiKeysService } from './api-keys.service';

const user = {
  userId: 'u-1',
  email: 'dev@test',
  role: 'USER',
  orgId: 'org-1',
  orgRole: 'OWNER',
} as AuthUser;

const stored = {
  id: 'key-1',
  organizationId: 'org-1',
  keyName: 'ci',
  keyPrefix: 'sk_live_Ab3d',
  keyHash: 'hash-1',
  isActive: true,
};

function setup(found: typeof stored | null = stored) {
  const tx = {
    apiKey: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'key-new', isActive: true, ...data }),
      ),
      update: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...stored, ...data }),
      ),
    },
  };
  const prisma = {
    apiKey: {
      ...tx.apiKey,
      findMany: jest.fn().mockResolvedValue([stored]),
      findFirst: jest.fn().mockResolvedValue(found),
      update: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...stored, ...data }),
      ),
    },
    $transaction: jest.fn((work: (client: typeof tx) => Promise<unknown>) => work(tx)),
  };
  const cache = { evictApiKey: jest.fn().mockResolvedValue(undefined) };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const service = new ApiKeysService(
    prisma as unknown as PrismaService,
    cache as unknown as GatewayConfigRepository,
    audit as unknown as AuditService,
  );
  return { service, prisma, tx, cache, audit };
}

describe('ApiKeysService', () => {
  it('returns the plaintext once and stores only its hash and prefix', async () => {
    const { service, tx } = setup();
    const created = await service.create(user, {
      keyName: 'ci',
      allowedApis: [],
      rateLimitPerMinute: 60,
      ipWhitelist: '  ',
    });
    const data = tx.apiKey.create.mock.calls[0][0].data;

    expect(ApiKeyRules.looksValid(created.apiKey)).toBe(true);
    expect(data.keyHash).toBe(ApiKeyRules.hash(created.apiKey));
    expect(JSON.stringify(data)).not.toContain(created.apiKey);
    expect(data).toMatchObject({ organizationId: 'org-1', ipWhitelist: null });
    expect(created).not.toHaveProperty('keyHash');
    expect(created.maskedKey).toMatch(/^sk_live_.{4}•+$/);
  });

  it('refuses a key that would already be expired', async () => {
    const { service, tx } = setup();
    const create = (expiresAt: string) =>
      service.create(user, { keyName: 'ci', allowedApis: [], rateLimitPerMinute: 60, expiresAt });
    await expect(create('2020-01-01T00:00:00.000Z')).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.apiKey.create).not.toHaveBeenCalled();
    await expect(create(new Date(Date.now() + 60_000).toISOString())).resolves.toBeDefined();
  });

  it('never exposes the hash in lists, and only lists the current organization', async () => {
    const { service, prisma } = setup();
    const keys = await service.list(user);
    expect(keys[0]).not.toHaveProperty('keyHash');
    expect(prisma.apiKey.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-1', isDeleted: false } }),
    );
  });

  it('evicts the gateway cache when a key is paused, so it stops working at once', async () => {
    const { service, cache, audit } = setup();
    const updated = await service.toggle(user, 'key-1');
    expect(updated.isActive).toBe(false);
    expect(cache.evictApiKey).toHaveBeenCalledWith('hash-1');
    expect(audit.record).toHaveBeenCalledWith(
      user,
      expect.objectContaining({ action: 'API_KEY_PAUSED' }),
    );
  });

  it('changes what a key may do without changing the key', async () => {
    const { service, cache, tx, audit } = setup();
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    const updated = await service.update(user, 'key-1', {
      allowedApis: ['fx'],
      ipWhitelist: '10.0.0.0/8',
      expiresAt,
    });
    expect(updated).toMatchObject({ allowedApis: ['fx'], ipWhitelist: '10.0.0.0/8' });
    expect(updated).not.toHaveProperty('keyHash');
    const { data } = tx.apiKey.update.mock.calls[0][0];
    expect(data).toMatchObject({ expiresAt: new Date(expiresAt), keyName: undefined });
    expect(data).not.toHaveProperty('keyHash');
    expect(cache.evictApiKey).toHaveBeenCalledWith('hash-1');
    expect(audit.record).toHaveBeenCalledWith(
      user,
      expect.objectContaining({ action: 'API_KEY_UPDATED' }),
      tx,
    );
  });

  it('clears the expiry and the address list, and leaves out what was not sent', async () => {
    const { service, tx } = setup();
    await service.update(user, 'key-1', { expiresAt: null, ipWhitelist: '' });
    expect(tx.apiKey.update.mock.calls[0][0].data).toMatchObject({
      expiresAt: null,
      ipWhitelist: null,
    });
    await service.update(user, 'key-1', { keyName: 'renamed' });
    expect(tx.apiKey.update.mock.calls[1][0].data).toMatchObject({
      keyName: 'renamed',
      expiresAt: undefined,
      ipWhitelist: undefined,
    });
  });

  it('evicts the gateway cache when a key is revoked', async () => {
    const { service, cache, tx } = setup();
    await service.revoke(user, 'key-1');
    expect(tx.apiKey.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ isDeleted: true, isActive: false }),
      }),
    );
    expect(cache.evictApiKey).toHaveBeenCalledWith('hash-1');
  });

  it('cannot touch a key of another organization', async () => {
    const { service, cache } = setup(null);
    await expect(service.revoke(user, 'key-x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.toggle(user, 'key-x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.update(user, 'key-x', {})).rejects.toBeInstanceOf(NotFoundException);
    expect(cache.evictApiKey).not.toHaveBeenCalled();
  });
});
