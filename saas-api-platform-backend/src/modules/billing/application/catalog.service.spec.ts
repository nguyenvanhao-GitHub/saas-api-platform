import { ConfigService } from '@nestjs/config';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { RedisService } from '../../../shared/redis/redis.service';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { CatalogService } from './catalog.service';

const user = { userId: 'user-1', orgId: 'org-1', email: 'dev@test.local' } as AuthUser;
const product = {
  id: 'prod-1',
  code: 'FX_PRO',
  name: 'FX Pro',
  planType: 'METERED',
  basePrice: new Prisma.Decimal('49.50'),
  rateLimitPerMinute: 600,
  isDeleted: false,
};

function coupon(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c-1',
    code: 'SAVE10',
    discountType: 'PERCENTAGE',
    discountValue: new Prisma.Decimal(10),
    status: 'ACTIVE',
    maxUses: 5,
    timesUsed: 0,
    expiresAt: null,
    isDeleted: false,
    ...overrides,
  };
}

function setup(
  found: {
    coupon?: ReturnType<typeof coupon> | null;
    cachedProducts?: unknown;
    /** Active plans of the organization. */
    active?: object[];
    subscription?: object;
  } = {},
) {
  const prisma = {
    $transaction: (work: (db: unknown) => unknown) => work(prisma),
    apiProduct: {
      findMany: jest.fn().mockResolvedValue([product]),
      findFirst: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === product.id ? product : null),
      ),
      create: jest.fn().mockResolvedValue(product),
      update: jest.fn().mockResolvedValue(product),
    },
    $queryRaw: jest.fn().mockResolvedValue([]),
    subscription: {
      findMany: jest.fn().mockResolvedValue(found.active ?? []),
      create: jest.fn(({ data }: { data: object }) => Promise.resolve({ id: 'sub-new', ...data })),
      findFirst: jest.fn().mockResolvedValue(found.subscription ?? null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    notification: { create: jest.fn().mockResolvedValue({}) },
    coupon: {
      findFirst: jest.fn().mockResolvedValue(found.coupon === undefined ? coupon() : found.coupon),
      create: jest.fn(() => Promise.resolve(coupon())),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const redis = {
    getJson: jest.fn().mockResolvedValue(found.cachedProducts ?? null),
    setJson: jest.fn().mockResolvedValue(undefined),
    delByPrefix: jest.fn().mockResolvedValue(undefined),
  };
  const webhooks = { publish: jest.fn().mockResolvedValue(undefined) };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const realtime = { emitNotification: jest.fn() };
  const service = new CatalogService(
    prisma as unknown as PrismaService,
    redis as unknown as RedisService,
    webhooks as unknown as WebhooksService,
    audit as unknown as AuditService,
    realtime as unknown as RealtimeGateway,
  );
  return { service, prisma, redis, webhooks, audit, realtime };
}

describe('CatalogService', () => {
  it('uses the configured settlement rate when quoting', async () => {
    const { prisma, redis, webhooks, audit } = setup();
    const service = new CatalogService(
      prisma as unknown as PrismaService,
      redis as unknown as RedisService,
      webhooks as unknown as WebhooksService,
      audit as unknown as AuditService,
      {} as RealtimeGateway,
      // Not a real ConfigService: it reads process.env first, so a local .env would win.
      { get: () => 26000 } as unknown as ConfigService,
    );
    const result = await service.quote({ planType: 'FIXED', requestsUsed: 0, basePriceUsd: 10 });
    expect(result.totalVnd).toBe(286000);
  });
  describe('products', () => {
    it('caches products with numeric prices, so the cached copy matches the contract', async () => {
      const { service, redis } = setup();
      const products = await service.listProducts();
      expect(products[0].basePrice).toBe(49.5);
      // Buyers see what each call costs before they choose a plan.
      expect(products[0].usageTiers).toMatchObject([
        { upTo: 1000, unitPriceUsd: 0 },
        { upTo: null, unitPriceUsd: 0.005 },
      ]);
      expect(redis.setJson).toHaveBeenCalledWith('cache:products:all', products, 120);
    });

    it('serves the cached list without querying the database', async () => {
      const { service, prisma } = setup({ cachedProducts: [{ id: 'cached' }] });
      await expect(service.listProducts()).resolves.toEqual([{ id: 'cached' }]);
      expect(prisma.apiProduct.findMany).not.toHaveBeenCalled();
    });

    it('evicts the product cache after every change', async () => {
      const { service, redis, audit } = setup();
      const dto = { name: 'X', basePrice: 1, planType: 'FIXED', rateLimitPerMinute: 10 } as never;
      await service.createProduct(user, dto);
      await service.updateProduct(user, 'prod-1', dto);
      await service.deleteProduct(user, 'prod-1');
      expect(audit.record.mock.calls.map(([, entry]) => entry.action)).toEqual([
        'PRODUCT_CREATED',
        'PRODUCT_UPDATED',
        'PRODUCT_DELETED',
      ]);
      expect(
        redis.delByPrefix.mock.calls.filter(([prefix]) => prefix === 'cache:products:'),
      ).toHaveLength(3);
      // Customers keep the rate limit they bought, so routes need no refresh.
      expect(redis.delByPrefix).not.toHaveBeenCalledWith('gw:route:');
    });

    it('answers 404 for a deleted or unknown product', async () => {
      const { service } = setup();
      await expect(service.getProduct('missing')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('creating coupons', () => {
    const create = (overrides: Record<string, unknown>) => {
      const { service, prisma } = setup();
      const dto = { code: 'X', discountType: 'PERCENTAGE', discountValue: 50, maxUses: 1 };
      return { prisma, result: service.createCoupon(user, { ...dto, ...overrides } as never) };
    };

    it.each([
      ['more than 100 percent', { discountValue: 150 }],
      ['an expiry date in the past', { expiresAt: '2020-01-01T00:00:00Z' }],
    ])('refuses %s', async (_name, overrides) => {
      const { prisma, result } = create(overrides);
      await expect(result).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.coupon.create).not.toHaveBeenCalled();
    });

    it('accepts a fixed amount above 100', async () => {
      const { result } = create({ discountType: 'FIXED_AMOUNT', discountValue: 150 });
      await expect(result).resolves.toBeDefined();
    });
  });

  describe('subscribing', () => {
    it('buys the plan at its terms of today and publishes subscription.created', async () => {
      const { service, prisma, webhooks, redis } = setup();
      await service.subscribe(user, 'prod-1');
      expect(prisma.subscription.create.mock.calls[0][0].data).toMatchObject({
        organizationId: 'org-1',
        userId: 'user-1',
        productId: 'prod-1',
        basePrice: product.basePrice,
        planType: 'METERED',
        rateLimitPerMinute: 600,
        createdAt: expect.any(Date),
      });
      expect(webhooks.publish).toHaveBeenCalledWith(
        'org-1',
        'subscription.created',
        { subscriptionId: 'sub-new', productCode: 'FX_PRO', planType: 'METERED' },
        prisma,
      );
      expect(redis.delByPrefix).toHaveBeenCalledWith('gw:route:');
    });

    it('changes nothing when the plan is already active, so a double click is harmless', async () => {
      const active = { id: 'sub-1', productId: 'prod-1', status: 'ACTIVE', couponCode: null };
      const { service, prisma, webhooks, realtime } = setup({ active: [active] });
      await expect(service.subscribe(user, 'prod-1')).resolves.toBe(active);
      // A coupon applies from the purchase on, not to a plan already held.
      await expect(service.subscribe(user, 'prod-1', 'SAVE10')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.subscription.create).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(webhooks.publish).not.toHaveBeenCalled();
      expect(realtime.emitNotification).not.toHaveBeenCalled();
    });

    it('ends the plan held until now at the moment the new one starts', async () => {
      const old = { id: 'sub-1', productId: 'prod-0', product: { code: 'BASIC', name: 'Basic' } };
      const { service, prisma, audit, webhooks } = setup({ active: [old] });
      await service.subscribe(user, 'prod-1');
      const [{ where, data }] = prisma.subscription.updateMany.mock.calls[0];
      expect(where).toEqual({ id: 'sub-1', organizationId: 'org-1', status: 'ACTIVE' });
      expect(data).toMatchObject({ status: 'CANCELLED' });
      expect(prisma.subscription.create.mock.calls[0][0].data).toMatchObject({
        createdAt: data.cancelledAt,
      });
      expect(audit.record.mock.calls.map(([, entry]) => entry.action)).toEqual([
        'SUBSCRIPTION_CANCELLED',
        'SUBSCRIPTION_CREATED',
      ]);
      expect(webhooks.publish.mock.calls.map(([, event]) => event)).toEqual([
        'subscription.cancelled',
        'subscription.created',
      ]);
      expect(prisma.notification.create.mock.calls[0][0].data).toMatchObject({
        messageKey: 'plan_switched',
        params: { previous: 'Basic', product: 'FX Pro' },
      });
    });

    it('saves the terms of the coupon on the plan and uses the coupon once', async () => {
      const { service, prisma } = setup();
      await service.subscribe(user, 'prod-1', 'SAVE10');
      expect(prisma.subscription.create.mock.calls[0][0].data).toMatchObject({
        couponCode: 'SAVE10',
        couponDiscountType: 'PERCENTAGE',
        couponDiscountValue: new Prisma.Decimal(10),
      });
      expect(prisma.coupon.updateMany).toHaveBeenCalledWith({
        where: { id: 'c-1', timesUsed: { lt: 5 } },
        data: { timesUsed: { increment: 1 } },
      });
    });

    it('refuses the purchase, instead of charging full price, when the coupon cannot be used', async () => {
      const expired = setup({ coupon: coupon({ expiresAt: new Date('2020-01-01') }) });
      await expect(expired.service.subscribe(user, 'prod-1', 'SAVE10')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(expired.prisma.subscription.create).not.toHaveBeenCalled();

      // Somebody else took the last use between the check and the update.
      const raced = setup();
      raced.prisma.coupon.updateMany.mockResolvedValue({ count: 0 });
      await expect(raced.service.subscribe(user, 'prod-1', 'SAVE10')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(raced.prisma.subscription.create).not.toHaveBeenCalled();
    });
  });

  describe('cancelling', () => {
    it('records when, and only touches a plan that is active', async () => {
      const { service, prisma, audit } = setup({ subscription: { id: 'sub-1', product } });
      await service.cancelSubscription(user, 'sub-1');
      // Cancelling again changes nothing, so it leaves no trail either.
      prisma.subscription.updateMany.mockResolvedValue({ count: 0 });
      await service.cancelSubscription(user, 'sub-1');
      expect(audit.record).toHaveBeenCalledTimes(1);
      expect(prisma.subscription.updateMany).toHaveBeenCalledWith({
        where: { id: 'sub-1', organizationId: 'org-1', status: 'ACTIVE' },
        data: { status: 'CANCELLED', cancelledAt: expect.any(Date), updatedBy: 'dev@test.local' },
      });
    });

    it("cannot cancel another organization's subscription", async () => {
      const { service, prisma } = setup();
      await expect(service.cancelSubscription(user, 'sub-x')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.subscription.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('coupons', () => {
    it('applies a percentage discount', async () => {
      const { service } = setup();
      const result = await service.validateCoupon({ code: 'SAVE10', originalPrice: 49.5 });
      // Nothing about how often it was used or may still be used.
      expect(result).toEqual({
        code: 'SAVE10',
        discountType: 'PERCENTAGE',
        discountValue: 10,
        expiresAt: null,
        discountedAmount: 4.95,
        finalPrice: 44.55,
      });
    });

    it('never discounts a fixed amount below zero', async () => {
      const { service } = setup({
        coupon: coupon({ discountType: 'FIXED_AMOUNT', discountValue: new Prisma.Decimal(80) }),
      });
      const result = await service.validateCoupon({ code: 'SAVE10', originalPrice: 49.5 });
      expect(result).toMatchObject({ discountedAmount: 49.5, finalPrice: 0 });
    });

    it.each([
      ['unknown', null, NotFoundException],
      ['expired', coupon({ expiresAt: new Date('2020-01-01') }), BadRequestException],
      ['used up', coupon({ timesUsed: 5 }), BadRequestException],
    ])('rejects an %s code', async (_label, found, error) => {
      const { service } = setup({ coupon: found });
      await expect(
        service.validateCoupon({ code: 'SAVE10', originalPrice: 10 }),
      ).rejects.toBeInstanceOf(error);
    });
  });

  describe('quotes', () => {
    const request = { planType: 'FIXED', basePriceUsd: 100, requestsUsed: 0 } as never;

    it('reports the coupon it applied', async () => {
      const { service } = setup();
      const quote = await service.quote({ ...(request as object), couponCode: 'SAVE10' } as never);
      expect(quote.appliedCouponCode).toBe('SAVE10');
    });

    it('still quotes with an unusable coupon, and says none was applied', async () => {
      const { service } = setup({ coupon: coupon({ timesUsed: 5 }) });
      const withBadCode = await service.quote({
        ...(request as object),
        couponCode: 'SAVE10',
      } as never);
      const without = await service.quote(request);
      expect(withBadCode.appliedCouponCode).toBeNull();
      expect(withBadCode).toEqual({ ...without, appliedCouponCode: null });
    });
  });
});
