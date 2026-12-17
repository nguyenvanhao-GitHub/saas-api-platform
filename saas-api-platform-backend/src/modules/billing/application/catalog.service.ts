import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ApiProduct, Coupon } from '@prisma/client';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../shared/http/pagination.dto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { PricingRules } from '../domain/pricing.rules';
import {
  CalculateQuoteDto,
  CreateCouponDto,
  UpsertProductDto,
  ValidateCouponDto,
} from '../presentation/http/dto/billing.dto';
import { t } from '../../../shared/i18n/translate';
import { notificationContent } from '../../../shared/i18n/notifications';

const PRODUCTS_CACHE_KEY = 'cache:products:all';
const PUBLIC_USER = { select: { id: true, email: true, fullName: true } } as const;
const ORG_SUMMARY = { select: { id: true, name: true, slug: true } } as const;

/** Plans (API products), subscriptions, coupons and price quotes. */
export type ProductView = Omit<ApiProduct, 'basePrice'> & { basePrice: number };

const toProductView = (product: ApiProduct): ProductView => ({
  ...product,
  basePrice: Number(product.basePrice),
});

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly webhooks: WebhooksService,
  ) {}

  // ---- Products -----------------------------------------------------------

  /**
   * Decimal prices are converted before caching: a Prisma Decimal serializes
   * to a string, so the cached copy would otherwise disagree with the contract.
   */
  async listProducts(): Promise<ProductView[]> {
    const cached = await this.redis.getJson<ProductView[]>(PRODUCTS_CACHE_KEY);
    if (cached) return cached;
    const items = await this.prisma.apiProduct.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: 'asc' },
    });
    const views = items.map(toProductView);
    await this.redis.setJson(PRODUCTS_CACHE_KEY, views, 120);
    return views;
  }

  async getProduct(id: string): Promise<ApiProduct> {
    const product = await this.prisma.apiProduct.findFirst({ where: { id, isDeleted: false } });
    if (!product) throw new NotFoundException(t('billing.product_not_found'));
    return product;
  }

  async createProduct(dto: UpsertProductDto): Promise<ApiProduct> {
    const created = await this.prisma.apiProduct.create({
      data: {
        code: dto.code ?? `API_${Date.now()}`,
        name: dto.name,
        description: dto.description ?? '',
        basePrice: dto.basePrice,
        planType: dto.planType,
        rateLimitPerMinute: dto.rateLimitPerMinute,
      },
    });
    await this.redis.delByPrefix('cache:products:');
    return created;
  }

  async updateProduct(id: string, dto: UpsertProductDto): Promise<ApiProduct> {
    await this.getProduct(id);
    const updated = await this.prisma.apiProduct.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        basePrice: dto.basePrice,
        planType: dto.planType,
        rateLimitPerMinute: dto.rateLimitPerMinute,
      },
    });
    await this.redis.delByPrefix('cache:products:');
    return updated;
  }

  async deleteProduct(id: string): Promise<void> {
    await this.prisma.apiProduct.update({ where: { id }, data: { isDeleted: true } });
    await this.redis.delByPrefix('cache:products:');
  }

  // ---- Subscriptions ------------------------------------------------------

  async subscribe(user: AuthUser, productId: string) {
    const product = await this.getProduct(productId);
    // A plan belongs to the organization; the member who subscribed is recorded.
    const subscription = await this.prisma.subscription.upsert({
      where: { organizationId_productId: { organizationId: user.orgId, productId } },
      update: { status: 'ACTIVE', isDeleted: false, updatedBy: user.email },
      create: {
        organizationId: user.orgId,
        userId: user.userId,
        productId,
        createdBy: user.email,
      },
      include: { product: true, user: PUBLIC_USER },
    });
    await this.prisma.notification.create({
      data: {
        userId: user.userId,
        ...notificationContent('subscribed', {
          product: product.name,
          planType: product.planType,
        }),
        type: 'SUCCESS',
      },
    });
    await this.webhooks.publish(user.orgId, 'subscription.created', {
      subscriptionId: subscription.id,
      productCode: product.code,
      planType: product.planType,
    });
    return subscription;
  }

  mySubscriptions(user: AuthUser) {
    return this.prisma.subscription.findMany({
      where: { organizationId: user.orgId, isDeleted: false },
      include: { product: true, user: PUBLIC_USER },
      orderBy: { createdAt: 'desc' },
    });
  }

  async cancelSubscription(user: AuthUser, id: string): Promise<void> {
    const sub = await this.prisma.subscription.findFirst({
      where: { id, organizationId: user.orgId, isDeleted: false },
    });
    if (!sub) throw new NotFoundException(t('billing.subscription_not_found'));
    await this.prisma.subscription.update({
      where: { id },
      data: { status: 'CANCELLED', updatedBy: user.email },
    });
  }

  async allSubscriptions(query: PaginationQueryDto) {
    const where = { isDeleted: false };
    const [items, total] = await Promise.all([
      this.prisma.subscription.findMany({
        where,
        include: { product: true, user: PUBLIC_USER, organization: ORG_SUMMARY },
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.size,
      }),
      this.prisma.subscription.count({ where }),
    ]);
    return toPageResponse(items, total, query.page, query.size);
  }

  // ---- Coupons & quotes ---------------------------------------------------

  listCoupons() {
    return this.prisma.coupon.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
  }

  createCoupon(dto: CreateCouponDto) {
    return this.prisma.coupon.create({
      data: {
        code: dto.code,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        maxUses: dto.maxUses,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
    });
  }

  async deleteCoupon(id: string): Promise<void> {
    await this.prisma.coupon.update({ where: { id }, data: { isDeleted: true } });
  }

  async validateCoupon(dto: ValidateCouponDto) {
    const coupon = await this.findUsableCoupon(dto.code);
    const value = Number(coupon.discountValue);
    const discountedAmount =
      coupon.discountType === 'PERCENTAGE'
        ? Number(((dto.originalPrice * value) / 100).toFixed(2))
        : Math.min(dto.originalPrice, value);
    return {
      ...coupon,
      discountedAmount,
      finalPrice: Math.max(0, Number((dto.originalPrice - discountedAmount).toFixed(2))),
    };
  }

  async quote(dto: CalculateQuoteDto) {
    const coupon = dto.couponCode
      ? await this.findUsableCoupon(dto.couponCode).catch(() => null)
      : null;
    const quote = PricingRules.calculate({
      planType: dto.planType,
      basePriceUsd: dto.basePriceUsd,
      requestsUsed: dto.requestsUsed,
      couponDiscountType: coupon?.discountType as 'PERCENTAGE' | 'FIXED_AMOUNT' | undefined,
      couponDiscountValue: coupon ? Number(coupon.discountValue) : undefined,
    });
    // An unusable code does not fail the quote, but the caller must be able to tell.
    return { ...quote, appliedCouponCode: coupon?.code ?? null };
  }

  private async findUsableCoupon(code: string): Promise<Coupon> {
    const coupon = await this.prisma.coupon.findFirst({
      where: { code, status: 'ACTIVE', isDeleted: false },
    });
    if (!coupon) throw new NotFoundException(t('billing.coupon_invalid'));
    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      throw new BadRequestException(t('billing.coupon_expired'));
    }
    if (coupon.timesUsed >= coupon.maxUses) {
      throw new BadRequestException(t('billing.coupon_used_up'));
    }
    return coupon;
  }
}
