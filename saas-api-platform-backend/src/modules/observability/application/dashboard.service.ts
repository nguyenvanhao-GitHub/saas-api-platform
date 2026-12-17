import { Injectable } from '@nestjs/common';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';

const PUBLIC_USER_FIELDS = { id: true, email: true, fullName: true } as const;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async admin() {
    const since = new Date(Date.now() - 30 * 24 * 3600_000);
    const [totalUsers, activeSubs, totalProducts, revenue, requests30d] = await Promise.all([
      this.prisma.user.count({ where: { isDeleted: false } }),
      this.prisma.subscription.findMany({
        where: { status: 'ACTIVE', isDeleted: false },
        select: { product: { select: { planType: true } } },
      }),
      this.prisma.apiProduct.count({ where: { isDeleted: false } }),
      this.prisma.invoice.aggregate({
        where: { status: 'PAID', isDeleted: false },
        _sum: { amount: true },
      }),
      // Gateway traffic of every organization; subscriptions keep no usage counter.
      this.prisma.requestTrace.count({ where: { timestamp: { gte: since } } }),
    ]);

    const subscriptionsByPlanType: Record<string, number> = { FIXED: 0, METERED: 0, TIERED: 0 };
    for (const sub of activeSubs) {
      subscriptionsByPlanType[sub.product.planType] =
        (subscriptionsByPlanType[sub.product.planType] ?? 0) + 1;
    }

    return {
      totalUsers,
      totalActiveSubscriptions: activeSubs.length,
      totalApiProducts: totalProducts,
      totalRevenue: Number(revenue._sum.amount ?? 0),
      totalApiRequestsProcessed: requests30d,
      subscriptionsByPlanType,
    };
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
          where: { organizationId: current.orgId, isDeleted: false, isActive: true },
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
