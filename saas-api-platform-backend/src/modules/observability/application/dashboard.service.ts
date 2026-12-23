import { Injectable } from '@nestjs/common';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';

const REQUESTS_KEY = 'dashboard:requests-30d';
const PUBLIC_USER_FIELDS = { id: true, email: true, fullName: true } as const;

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async admin() {
    const since = new Date(Date.now() - 30 * 24 * 3600_000);
    const [totalUsers, activePlans, totalProducts, revenue, requests30d] = await Promise.all([
      this.prisma.user.count({ where: { isDeleted: false } }),
      this.prisma.subscription.groupBy({
        by: ['planType'],
        where: { status: 'ACTIVE', isDeleted: false },
        _count: true,
      }),
      this.prisma.apiProduct.count({ where: { isDeleted: false } }),
      this.prisma.invoice.aggregate({
        where: { status: 'PAID', isDeleted: false },
        _sum: { amount: true },
      }),
      this.platformRequests(since),
    ]);

    const subscriptionsByPlanType: Record<string, number> = { FIXED: 0, METERED: 0, TIERED: 0 };
    let totalActiveSubscriptions = 0;
    for (const { planType, _count } of activePlans) {
      subscriptionsByPlanType[planType] = _count;
      totalActiveSubscriptions += _count;
    }

    return {
      totalUsers,
      totalActiveSubscriptions,
      totalApiProducts: totalProducts,
      totalRevenue: Number(revenue._sum.amount ?? 0),
      totalApiRequestsProcessed: requests30d,
      subscriptionsByPlanType,
    };
  }

  /**
   * Gateway traffic of every organization; subscriptions keep no usage counter. It reads
   * a month of traces, so the number is kept for a minute.
   */
  private async platformRequests(since: Date): Promise<number> {
    const known = await this.redis.get(REQUESTS_KEY);
    if (known) return Number(known);
    const count = await this.prisma.requestTrace.count({ where: { timestamp: { gte: since } } });
    await this.redis.set(REQUESTS_KEY, String(count), 60);
    return count;
  }

  async developer(current: AuthUser) {
    const since = new Date(Date.now() - 30 * 24 * 3600_000);
    const minuteAgo = new Date(Date.now() - 60_000);
    const [activeSubscriptions, recentInvoices, paid, monthRequests, lastMinute, activeKeys] =
      await Promise.all([
        this.prisma.subscription.findMany({
          where: { organizationId: current.orgId, status: 'ACTIVE', isDeleted: false },
          include: { product: true, user: { select: PUBLIC_USER_FIELDS } },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.invoice.findMany({
          where: { organizationId: current.orgId, isDeleted: false },
          include: { user: { select: PUBLIC_USER_FIELDS } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        // Every paid invoice, not only the ten listed.
        this.prisma.invoice.aggregate({
          where: { organizationId: current.orgId, status: 'PAID', isDeleted: false },
          _sum: { amount: true },
        }),
        this.prisma.requestTrace.count({
          where: { organizationId: current.orgId, timestamp: { gte: since } },
        }),
        this.prisma.requestTrace.count({
          where: { organizationId: current.orgId, timestamp: { gte: minuteAgo } },
        }),
        this.prisma.apiKey.count({
          where: {
            organizationId: current.orgId,
            isDeleted: false,
            isActive: true,
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
        }),
      ]);

    return {
      activeApiKeys: activeKeys,
      totalRequestsUsed: monthRequests,
      requestsThisMinute: lastMinute,
      totalSpent: Number(paid._sum.amount ?? 0),
      activeSubscriptions,
      recentInvoices,
    };
  }
}
