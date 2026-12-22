import { ConfigService } from '@nestjs/config';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ApiProduct, Coupon, Prisma } from '@prisma/client';
import { AuditAction } from '../../../shared/audit/audit-actions';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { RedisService } from '../../../shared/redis/redis.service';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { closedBillingPeriod, PricingRules } from '../domain/pricing.rules';
import {
  CalculateQuoteDto,
  CreateCouponDto,
  UpsertProductDto,
  ListSubscriptionsQuery,
  ValidateCouponDto,
} from '../presentation/http/dto/billing.dto';
import { t } from '../../../shared/i18n/translate';
import { notificationContent } from '../../../shared/i18n/notifications';

const PRODUCTS_CACHE_KEY = 'cache:products:all';
const PUBLIC_USER = { select: { id: true, email: true, fullName: true } } as const;
const ORG_SUMMARY = { select: { id: true, name: true, slug: true } } as const;
const NO_COUPON = { couponCode: null, couponDiscountType: null, couponDiscountValue: null };

/** Plans (API products), subscriptions, coupons and price quotes. */
export type ProductView = Omit<ApiProduct, 'basePrice'> & { basePrice: number };

const toProductView = (product: ApiProduct): ProductView => ({
  ...product,
  basePrice: Number(product.basePrice),
});

const describeProduct = ({ code, planType, basePrice, rateLimitPerMinute }: ApiProduct) =>
  `${code} ${planType} $${Number(basePrice)} ${rateLimitPerMinute}/min`;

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

  async createProduct(user: AuthUser, dto: UpsertProductDto): Promise<ApiProduct> {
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
    await this.audit.record(user, {
      action: 'PRODUCT_CREATED',
      resourceType: 'PRODUCT',
      resourceId: created.id,
      description: describeProduct(created),
    });
    await this.redis.delByPrefix('cache:products:');
    return created;
  }

  async updateProduct(user: AuthUser, id: string, dto: UpsertProductDto): Promise<ApiProduct> {
    const before = await this.getProduct(id);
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
    await this.audit.record(user, {
      action: 'PRODUCT_UPDATED',
      resourceType: 'PRODUCT',
      resourceId: id,
      description: `${describeProduct(before)} -> ${describeProduct(updated)}`,
    });
    await this.redis.delByPrefix('cache:products:');
    await this.redis.delByPrefix('gw:route:');
    return updated;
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
   * There is one row per organization and plan, and three ways to reach it:
   * - the plan is active: nothing changes, so a double click is harmless;
   * - it was cancelled after the last closed month: it resumes on its old terms,
   *   because that month is still owed and must be invoiced as it was sold;
   * - otherwise it is a new purchase. It starts today, so the months without it are
   *   not invoiced, and a coupon can be redeemed for as long as the plan is kept.
   */
  async subscribe(user: AuthUser, productId: string, couponCode?: string) {
    const product = await this.getProduct(productId);
    const include = { product: true, user: PUBLIC_USER } as const;
    // A plan belongs to the organization; the member who subscribed is recorded.
    const saved = await this.prisma.$transaction(async (db) => {
      // One plan change at a time per organization, or two clicks could use two coupons.
      await db.$queryRaw`SELECT id FROM organizations WHERE id = ${user.orgId}::uuid FOR NO KEY UPDATE`;
      const where = { organizationId_productId: { organizationId: user.orgId, productId } };
      const row = await db.subscription.findUnique({ where, include });
      const current = row && !row.isDeleted ? row : null;
      const { end } = closedBillingPeriod();
      const owed = !!current?.cancelledAt && current.cancelledAt >= end && current.createdAt < end;
      const keepsTerms = current && (current.status === 'ACTIVE' || owed);
      if (keepsTerms && couponCode && couponCode !== current.couponCode) {
        throw new BadRequestException(t('billing.coupon_new_plan_only'));
      }
      if (current?.status === 'ACTIVE') return current;

      const terms = keepsTerms
        ? {}
        : {
            createdAt: new Date(),
            ...(couponCode ? await this.redeemCoupon(db, couponCode) : NO_COUPON),
          };
      const subscription = await db.subscription.upsert({
        where,
        update: {
          ...terms,
          status: 'ACTIVE',
          cancelledAt: null,
          isDeleted: false,
          updatedBy: user.email,
        },
        create: {
          ...terms,
          organizationId: user.orgId,
          userId: user.userId,
          productId,
          createdBy: user.email,
        },
        include,
      });
      await db.notification.create({
        data: {
          userId: user.userId,
          ...notificationContent('subscribed', {
            product: product.name,
            planType: product.planType,
          }),
          type: 'SUCCESS',
        },
      });
      await this.webhooks.publish(
        user.orgId,
        'subscription.created',
        {
          subscriptionId: subscription.id,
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
          resourceId: subscription.id,
          description: [product.code, subscription.couponCode].filter(Boolean).join(', coupon '),
        },
        db,
      );
      return subscription;
    });
    await this.redis.delByPrefix('gw:route:');
    this.realtime.emitNotification(user.userId, { event: 'subscription:created' });
    return saved;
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
      include: { product: { select: { code: true } } },
    });
    if (!sub) throw new NotFoundException(t('billing.subscription_not_found'));
    // Only an active plan can be cancelled: cancelling again must not move the date
    // the invoices rely on.
    await this.prisma.$transaction(async (db) => {
      const { count } = await db.subscription.updateMany({
        where: { id, organizationId: user.orgId, status: 'ACTIVE' },
        data: { status: 'CANCELLED', cancelledAt: new Date(), updatedBy: user.email },
      });
      if (count === 0) return;
      await this.audit.record(
        user,
        {
          action: 'SUBSCRIPTION_CANCELLED',
          resourceType: 'SUBSCRIPTION',
          resourceId: id,
          description: sub.product.code,
        },
        db,
      );
    });
    await this.redis.delByPrefix('gw:route:');
  }

  async allSubscriptions(query: ListSubscriptionsQuery) {
    const where = { isDeleted: false, status: query.status };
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
    });
    await this.auditCoupon(user, 'COUPON_CREATED', coupon);
    return coupon;
  }

  async deleteCoupon(user: AuthUser, id: string): Promise<void> {
    const coupon = await this.prisma.coupon.update({ where: { id }, data: { isDeleted: true } });
    await this.auditCoupon(user, 'COUPON_DELETED', coupon);
  }

  private auditCoupon(user: AuthUser, action: AuditAction, coupon: Coupon) {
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
    return { ...coupon, discountedAmount: result.discountUsd, finalPrice: result.totalUsd };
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
