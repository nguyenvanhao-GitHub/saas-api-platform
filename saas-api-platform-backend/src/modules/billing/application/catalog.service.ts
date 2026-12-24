import { ConfigService } from '@nestjs/config';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Coupon, Prisma } from '@prisma/client';
import { AuditAction } from '../../../shared/audit/audit-actions';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { customerMatches } from '../../../shared/prisma/customer-search';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { RedisService } from '../../../shared/redis/redis.service';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { PlanType, PricingRules, USAGE_TIERS, UsageTier } from '../domain/pricing.rules';
import {
  CalculateQuoteDto,
  CreateCouponDto,
  UpsertProductDto,
  ListSubscriptionsQuery,
  ValidateCouponDto,
} from '../presentation/http/dto/billing.dto';
import { t } from '../../../shared/i18n/translate';
import { notificationContent } from '../../../shared/i18n/notifications';
import {
  ADMIN_SUBSCRIPTION_FIELDS,
  COUPON_FIELDS,
  PRODUCT_FIELDS,
  SUBSCRIPTION_FIELDS,
} from './billing.fields';

const PRODUCTS_CACHE_KEY = 'cache:products:all';

type Product = Prisma.ApiProductGetPayload<{ select: typeof PRODUCT_FIELDS }>;

export type ProductView = Omit<Product, 'basePrice'> & {
  basePrice: number;
  usageTiers: readonly UsageTier[];
};

const toProductView = (product: Product): ProductView => ({
  ...product,
  basePrice: Number(product.basePrice),
  usageTiers: USAGE_TIERS[product.planType as PlanType] ?? [],
});

const describeProduct = ({ code, planType, basePrice, rateLimitPerMinute }: Product) =>
  `${code} ${planType} $${Number(basePrice)} ${rateLimitPerMinute}/min`;

/** Plans (API products), subscriptions, coupons and price quotes. */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly webhooks: WebhooksService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
    private readonly config?: ConfigService,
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
      select: PRODUCT_FIELDS,
    });
    const views = items.map(toProductView);
    await this.redis.setJson(PRODUCTS_CACHE_KEY, views, 120);
    return views;
  }

  async getProduct(id: string): Promise<ProductView> {
    return toProductView(await this.findProduct(id));
  }

  private async findProduct(id: string): Promise<Product> {
    const product = await this.prisma.apiProduct.findFirst({
      where: { id, isDeleted: false },
      select: PRODUCT_FIELDS,
    });
    if (!product) throw new NotFoundException(t('billing.product_not_found'));
    return product;
  }

  async createProduct(user: AuthUser, dto: UpsertProductDto): Promise<ProductView> {
    const created = await this.prisma.apiProduct.create({
      data: {
        code: dto.code ?? `API_${Date.now()}`,
        name: dto.name,
        description: dto.description ?? '',
        basePrice: dto.basePrice,
        planType: dto.planType,
        rateLimitPerMinute: dto.rateLimitPerMinute,
      },
      select: PRODUCT_FIELDS,
    });
    await this.audit.record(user, {
      action: 'PRODUCT_CREATED',
      resourceType: 'PRODUCT',
      resourceId: created.id,
      description: describeProduct(created),
    });
    await this.redis.delByPrefix('cache:products:');
    return toProductView(created);
  }

  /** Customers keep the terms they bought; the new ones apply to later purchases. */
  async updateProduct(user: AuthUser, id: string, dto: UpsertProductDto): Promise<ProductView> {
    const before = await this.findProduct(id);
    const updated = await this.prisma.apiProduct.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        basePrice: dto.basePrice,
        planType: dto.planType,
        rateLimitPerMinute: dto.rateLimitPerMinute,
      },
      select: PRODUCT_FIELDS,
    });
    await this.audit.record(user, {
      action: 'PRODUCT_UPDATED',
      resourceType: 'PRODUCT',
      resourceId: id,
      description: `${describeProduct(before)} -> ${describeProduct(updated)}`,
    });
    await this.redis.delByPrefix('cache:products:');
    return toProductView(updated);
  }

  async deleteProduct(user: AuthUser, id: string): Promise<void> {
    const deleted = await this.prisma.apiProduct.update({
      where: { id },
      data: { isDeleted: true },
    });
    await this.audit.record(user, {
      action: 'PRODUCT_DELETED',
      resourceType: 'PRODUCT',
      resourceId: id,
      description: describeProduct(deleted),
    });
    await this.redis.delByPrefix('cache:products:');
  }

  // ---- Subscriptions ------------------------------------------------------

  /**
   * An organization has one plan at a time, and every purchase is a row of its own:
   * - the plan is already active: nothing changes, so a double click is harmless;
   * - another plan is active: it ends now and the new one starts now, and the invoice
   *   of the month charges each for the time it was held;
   * - a plan bought again starts with the price and coupon of today.
   */
  async subscribe(user: AuthUser, productId: string, couponCode?: string) {
    const product = await this.findProduct(productId);
    // A plan belongs to the organization; the member who subscribed is recorded.
    const { subscription, changed } = await this.prisma.$transaction(async (db) => {
      // One plan change at a time per organization, or two clicks could buy two plans.
      await db.$queryRaw`SELECT id FROM organizations WHERE id = ${user.orgId}::uuid FOR NO KEY UPDATE`;
      const active = await db.subscription.findMany({
        where: { organizationId: user.orgId, status: 'ACTIVE', isDeleted: false },
        select: SUBSCRIPTION_FIELDS,
        orderBy: { createdAt: 'asc' },
      });
      const same = active.find((sub) => sub.productId === productId);
      if (same) {
        if (couponCode && couponCode !== same.couponCode) {
          throw new BadRequestException(t('billing.coupon_new_plan_only'));
        }
        return { subscription: same, changed: false };
      }

      const now = new Date();
      for (const old of active) await this.endPlan(db, user, old.id, old.product.code, now);
      const created = await db.subscription.create({
        data: {
          organizationId: user.orgId,
          userId: user.userId,
          productId,
          basePrice: product.basePrice,
          planType: product.planType,
          rateLimitPerMinute: product.rateLimitPerMinute,
          ...(couponCode ? await this.redeemCoupon(db, couponCode) : {}),
          createdAt: now,
          createdBy: user.email,
        },
        select: SUBSCRIPTION_FIELDS,
      });
      const content = active.length
        ? notificationContent('plan_switched', {
            product: product.name,
            previous: active.map((old) => old.product.name).join(', '),
          })
        : notificationContent('subscribed', { product: product.name });
      await db.notification.create({ data: { userId: user.userId, ...content, type: 'SUCCESS' } });
      await this.webhooks.publish(
        user.orgId,
        'subscription.created',
        {
          subscriptionId: created.id,
          productCode: product.code,
          planType: product.planType,
        },
        db,
      );
      await this.audit.record(
        user,
        {
          action: 'SUBSCRIPTION_CREATED',
          resourceType: 'SUBSCRIPTION',
          resourceId: created.id,
          description: [product.code, created.couponCode].filter(Boolean).join(', coupon '),
        },
        db,
      );
      return { subscription: created, changed: true };
    });
    if (changed) {
      await this.redis.delByPrefix('gw:route:');
      this.realtime.emitNotification(user.userId, { event: 'subscription:created' });
    }
    return subscription;
  }

  /** Ends a plan once: ending it again must not move the date the invoices rely on. */
  private async endPlan(
    db: Prisma.TransactionClient,
    user: AuthUser,
    id: string,
    productCode: string,
    now = new Date(),
  ): Promise<void> {
    const { count } = await db.subscription.updateMany({
      where: { id, organizationId: user.orgId, status: 'ACTIVE' },
      data: { status: 'CANCELLED', cancelledAt: now, updatedBy: user.email },
    });
    if (count === 0) return;
    await this.audit.record(
      user,
      {
        action: 'SUBSCRIPTION_CANCELLED',
        resourceType: 'SUBSCRIPTION',
        resourceId: id,
        description: productCode,
      },
      db,
    );
    const data = { subscriptionId: id, productCode };
    await this.webhooks.publish(user.orgId, 'subscription.cancelled', data, db);
  }

  mySubscriptions(user: AuthUser) {
    return this.prisma.subscription.findMany({
      where: { organizationId: user.orgId, isDeleted: false },
      select: SUBSCRIPTION_FIELDS,
      orderBy: { createdAt: 'desc' },
    });
  }

  async cancelSubscription(user: AuthUser, id: string): Promise<void> {
    const sub = await this.prisma.subscription.findFirst({
      where: { id, organizationId: user.orgId, isDeleted: false },
      include: { product: { select: { code: true } } },
    });
    if (!sub) throw new NotFoundException(t('billing.subscription_not_found'));
    await this.prisma.$transaction((db) => this.endPlan(db, user, id, sub.product.code));
    await this.redis.delByPrefix('gw:route:');
  }

  async allSubscriptions(query: ListSubscriptionsQuery) {
    const where: Prisma.SubscriptionWhereInput = {
      isDeleted: false,
      status: query.status,
      ...(query.search ? { organization: customerMatches(query.search) } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.subscription.findMany({
        where,
        select: ADMIN_SUBSCRIPTION_FIELDS,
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
      select: COUPON_FIELDS,
    });
  }

  async createCoupon(user: AuthUser, dto: CreateCouponDto) {
    if (dto.discountType === 'PERCENTAGE' && dto.discountValue > 100) {
      throw new BadRequestException(t('billing.coupon_percent_max'));
    }
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && expiresAt <= new Date()) {
      throw new BadRequestException(t('billing.coupon_expiry_past'));
    }
    const coupon = await this.prisma.coupon.create({
      data: {
        code: dto.code,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        maxUses: dto.maxUses,
        expiresAt,
      },
      select: COUPON_FIELDS,
    });
    await this.auditCoupon(user, 'COUPON_CREATED', coupon);
    return coupon;
  }

  async deleteCoupon(user: AuthUser, id: string): Promise<void> {
    const coupon = await this.prisma.coupon.update({ where: { id }, data: { isDeleted: true } });
    await this.auditCoupon(user, 'COUPON_DELETED', coupon);
  }

  private auditCoupon(
    user: AuthUser,
    action: AuditAction,
    coupon: Pick<Coupon, 'id' | 'code' | 'discountType' | 'discountValue' | 'maxUses'>,
  ) {
    const unit = coupon.discountType === 'PERCENTAGE' ? '%' : ' USD';
    return this.audit.record(user, {
      action,
      resourceType: 'COUPON',
      resourceId: coupon.id,
      description: `${coupon.code}: -${Number(coupon.discountValue)}${unit}, ${coupon.maxUses} uses`,
    });
  }

  async validateCoupon(dto: ValidateCouponDto) {
    const coupon = await this.findUsableCoupon(dto.code);
    const result = PricingRules.calculate({
      planType: 'FIXED',
      basePriceUsd: dto.originalPrice,
      requestsUsed: 0,
      vatRate: 0,
      couponDiscountType: coupon.discountType as 'PERCENTAGE' | 'FIXED_AMOUNT',
      couponDiscountValue: Number(coupon.discountValue),
    });
    // Only what the buyer needs: how often a coupon was used is the platform's business.
    return {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: Number(coupon.discountValue),
      expiresAt: coupon.expiresAt,
      discountedAmount: result.discountUsd,
      finalPrice: result.totalUsd,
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
      vndExchangeRate: Number(this.config?.get('USD_VND_RATE', 25450) ?? 25450),
      couponDiscountType: coupon?.discountType as 'PERCENTAGE' | 'FIXED_AMOUNT' | undefined,
      couponDiscountValue: coupon ? Number(coupon.discountValue) : undefined,
    });
    // An unusable code does not fail the quote, but the caller must be able to tell.
    return { ...quote, appliedCouponCode: coupon?.code ?? null };
  }

  /** Uses the coupon once and returns the terms to save on the subscription. */
  private async redeemCoupon(db: Prisma.TransactionClient, code: string) {
    const coupon = await this.findUsableCoupon(code, db);
    // Checked again while counting, so two buyers cannot both take the last use.
    const { count } = await db.coupon.updateMany({
      where: { id: coupon.id, timesUsed: { lt: coupon.maxUses } },
      data: { timesUsed: { increment: 1 } },
    });
    if (count === 0) throw new BadRequestException(t('billing.coupon_used_up'));
    return {
      couponCode: coupon.code,
      couponDiscountType: coupon.discountType,
      couponDiscountValue: coupon.discountValue,
    };
  }

  private async findUsableCoupon(
    code: string,
    db: Pick<Prisma.TransactionClient, 'coupon'> = this.prisma,
  ): Promise<Coupon> {
    const coupon = await db.coupon.findFirst({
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
