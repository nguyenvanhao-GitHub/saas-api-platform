import { Injectable } from '@nestjs/common';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';

const PUBLIC_USER_FIELDS = { id: true, email: true, fullName: true } as const;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async admin() {
    const [totalUsers, activeSubs, totalProducts, revenue] = await Promise.all([
      this.prisma.user.count({ where: { isDeleted: false } }),
      this.prisma.subscription.findMany({
        where: { status: 'ACTIVE', isDeleted: false },
        select: { totalRequestsUsed: true, product: { select: { planType: true } } },
      }),
      this.prisma.apiProduct.count({ where: { isDeleted: false } }),
      this.prisma.invoice.aggregate({
        where: { status: 'PAID', isDeleted: false },
        _sum: { amount: true },
      }),
    ]);

    const subscriptionsByPlanType: Record<string, number> = { FIXED: 0, METERED: 0 };
    for (const sub of activeSubs) {
      subscriptionsByPlanType[sub.product.planType] =
        (subscriptionsByPlanType[sub.product.planType] ?? 0) + 1;
    }

    return {
      totalUsers,
      totalActiveSubscriptions: activeSubs.length,
      totalApiProducts: totalProducts,
      totalRevenue: Number(revenue._sum.amount ?? 0),
      totalApiRequestsProcessed: activeSubs.reduce(
        (sum, sub) => sum + Number(sub.totalRequestsUsed),
        0,
      ),
      subscriptionsByPlanType,
    };
  }

  async developer(current: AuthUser) {
    const since = new Date(Date.now() - 30 * 24 * 3600_000);
    const minuteAgo = new Date(Date.now() - 60_000);
    const [activeSubscriptions, recentInvoices, monthRequests, lastMinute, activeKeys] =
      await Promise.all([
        this.prisma.subscription.findMany({
          where: { userId: current.userId, status: 'ACTIVE', isDeleted: false },
          include: { product: true, user: { select: PUBLIC_USER_FIELDS } },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.invoice.findMany({
          where: { userId: current.userId, isDeleted: false },
          include: { user: { select: PUBLIC_USER_FIELDS } },
          orderBy: { createdAt: 'desc' },
          take: 10,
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
      totalSpent: recentInvoices
        .filter((invoice) => invoice.status === 'PAID')
        .reduce((sum, invoice) => sum + Number(invoice.amount), 0),
      activeSubscriptions,
      recentInvoices,
    };
  }
}
