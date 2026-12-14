import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../../core/auth/auth-guards';
import { ok, toPageResponse } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';

@ApiTags('Subscriptions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post(':productId')
  @ApiOperation({ summary: 'Subscribe to an API product' })
  async subscribe(
    @CurrentUser() user: AuthUserPayload,
    @Param('productId') productId: string,
  ) {
    const product = await this.prisma.apiProduct.findFirst({
      where: { id: productId, isDeleted: false },
    });
    if (!product) throw new NotFoundException('API Product không tồn tại');

    const existing = await this.prisma.subscription.findUnique({
      where: { userId_productId: { userId: user.userId, productId } },
      include: { user: true, product: true },
    });

    if (existing) {
      const reactivated = await this.prisma.subscription.update({
        where: { id: existing.id },
        data: { status: 'ACTIVE', isDeleted: false },
        include: { user: true, product: true },
      });
      return ok(reactivated, 'Đăng ký gói API thành công');
    }

    const created = await this.prisma.subscription.create({
      data: {
        userId: user.userId,
        productId,
        status: 'ACTIVE',
        totalRequestsUsed: 0n,
        createdBy: user.email,
      },
      include: { user: true, product: true },
    });

    await this.prisma.notification.create({
      data: {
        userId: user.userId,
        title: 'Đăng ký gói API thành công',
        content: `Bạn đã kích hoạt gói ${product.name} (${product.planType}).`,
        type: 'SUCCESS',
      },
    });

    return ok(created, 'Đăng ký gói API thành công');
  }

  @Get('me')
  @ApiOperation({ summary: 'List current user subscriptions' })
  async getMySubscriptions(@CurrentUser() user: AuthUserPayload) {
    const items = await this.prisma.subscription.findMany({
      where: { userId: user.userId, isDeleted: false },
      include: { user: true, product: true },
      orderBy: { createdAt: 'desc' },
    });
    return ok(items);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel an active subscription' })
  async cancel(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    const sub = await this.prisma.subscription.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!sub) throw new NotFoundException('Subscription không tồn tại');

    await this.prisma.subscription.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
    return ok(null, 'Đã hủy gói đăng ký');
  }

  @Get('admin')
  @Roles('ROLE_ADMIN')
  @ApiOperation({ summary: 'Admin: paginated list of all subscriptions' })
  async getAll(@Query('page') page = '0', @Query('size') size = '10') {
    const p = Math.max(0, Number(page) || 0);
    const s = Math.max(1, Number(size) || 10);
    const [items, total] = await Promise.all([
      this.prisma.subscription.findMany({
        where: { isDeleted: false },
        include: { user: true, product: true },
        orderBy: { createdAt: 'desc' },
        skip: p * s,
        take: s,
      }),
      this.prisma.subscription.count({ where: { isDeleted: false } }),
    ]);
    return ok(toPageResponse(items, total, p, s));
  }
}
