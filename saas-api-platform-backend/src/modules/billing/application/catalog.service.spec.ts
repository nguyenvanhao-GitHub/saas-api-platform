import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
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
  found: { coupon?: ReturnType<typeof coupon> | null; cachedProducts?: unknown } = {},
) {
  const prisma = {
    apiProduct: {
      findMany: jest.fn().mockResolvedValue([product]),
      findFirst: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === product.id ? product : null),
      ),
      create: jest.fn().mockResolvedValue(product),
      update: jest.fn().mockResolvedValue(product),
    },
    subscription: {
      upsert: jest.fn().mockResolvedValue({ id: 'sub-1', status: 'ACTIVE' }),
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
    },
    notification: { create: jest.fn().mockResolvedValue({}) },
    coupon: {
      findFirst: jest.fn().mockResolvedValue(found.coupon === undefined ? coupon() : found.coupon),
    },
  };
  const redis = {
    getJson: jest.fn().mockResolvedValue(found.cachedProducts ?? null),
    setJson: jest.fn().mockResolvedValue(undefined),
    delByPrefix: jest.fn().mockResolvedValue(undefined),
  };
  const webhooks = { publish: jest.fn().mockResolvedValue(undefined) };
  const service = new CatalogService(
    prisma as unknown as PrismaService,
    redis as unknown as RedisService,
    webhooks as unknown as WebhooksService,
  );
  return { service, prisma, redis, webhooks };
}

describe('CatalogService', () => {
  describe('products', () => {
    it('caches products with numeric prices, so the cached copy matches the contract', async () => {
      const { service, redis } = setup();
      const products = await service.listProducts();
      expect(products[0].basePrice).toBe(49.5);
      expect(redis.setJson).toHaveBeenCalledWith('cache:products:all', products, 120);
    });

    it('serves the cached list without querying the database', async () => {
      const { service, prisma } = setup({ cachedProducts: [{ id: 'cached' }] });
      await expect(service.listProducts()).resolves.toEqual([{ id: 'cached' }]);
      expect(prisma.apiProduct.findMany).not.toHaveBeenCalled();
    });

    it('evicts the product cache after every change', async () => {
      const { service, redis } = setup();
      const dto = { name: 'X', basePrice: 1, planType: 'FIXED', rateLimitPerMinute: 10 } as never;
      await service.createProduct(dto);
      await service.updateProduct('prod-1', dto);
      await service.deleteProduct('prod-1');
      expect(redis.delByPrefix).toHaveBeenCalledTimes(3);
    });

    it('answers 404 for a deleted or unknown product', async () => {
      const { service } = setup();
      await expect(service.getProduct('missing')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('subscribing', () => {
    it('subscribes the organization, records the member, and publishes subscription.created', async () => {
      const { service, prisma, webhooks } = setup();
      await service.subscribe(user, 'prod-1');
      expect(prisma.subscription.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { organizationId_productId: { organizationId: 'org-1', productId: 'prod-1' } },
          update: { status: 'ACTIVE', isDeleted: false, updatedBy: 'dev@test.local' },
          create: expect.objectContaining({ organizationId: 'org-1', userId: 'user-1' }),
        }),
      );
      expect(webhooks.publish).toHaveBeenCalledWith('org-1', 'subscription.created', {
        subscriptionId: 'sub-1',
        productCode: 'FX_PRO',
        planType: 'METERED',
      });
    });

    it("cannot cancel another user's subscription", async () => {
      const { service, prisma } = setup();
      await expect(service.cancelSubscription(user, 'sub-x')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.subscription.update).not.toHaveBeenCalled();
    });
  });

  describe('coupons', () => {
    it('applies a percentage discount', async () => {
      const { service } = setup();
      const result = await service.validateCoupon({ code: 'SAVE10', originalPrice: 49.5 });
      expect(result).toMatchObject({ discountedAmount: 4.95, finalPrice: 44.55 });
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
