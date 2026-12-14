import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../../core/auth/auth-guards';
import { ok } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';

@ApiTags('Coupons')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('coupons')
export class CouponsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List all active coupons' })
  async list() {
    const items = await this.prisma.coupon.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    return ok(items);
  }

  @Post('validate')
  @ApiOperation({ summary: 'Validate coupon code and calculate discount' })
  async validate(@Body() body: { code: string; originalPrice: number }) {
    const coupon = await this.prisma.coupon.findFirst({
      where: {
        code: (body.code || '').trim().toUpperCase(),
        status: 'ACTIVE',
        isDeleted: false,
      },
    });
    if (!coupon) throw new NotFoundException('Mã giảm giá không hợp lệ');
    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      throw new BadRequestException('Mã giảm giá đã hết hạn');
    }
    if (coupon.timesUsed >= coupon.maxUses) {
      throw new BadRequestException('Mã giảm giá đã hết lượt sử dụng');
    }

    const price = Number(body.originalPrice || 0);
    const val = Number(coupon.discountValue);
    const discountedAmount =
      coupon.discountType === 'PERCENTAGE'
        ? Number(((price * val) / 100).toFixed(2))
        : Math.min(price, val);
    const finalPrice = Math.max(0, Number((price - discountedAmount).toFixed(2)));

    return ok({
      ...coupon,
      discountedAmount,
      finalPrice,
    });
  }

  @Post()
  @Roles('ROLE_ADMIN')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin: create coupon' })
  async create(@Body() body: any) {
    const created = await this.prisma.coupon.create({
      data: {
        code: (body.code || '').trim().toUpperCase(),
        discountType: body.discountType || 'PERCENTAGE',
        discountValue: Number(body.discountValue ?? 10),
        maxUses: Number(body.maxUses ?? 100),
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        status: 'ACTIVE',
      },
    });
    return ok(created, 'Tạo mã giảm giá thành công');
  }

  @Delete(':id')
  @Roles('ROLE_ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Admin: delete coupon' })
  async remove(@Param('id') id: string) {
    await this.prisma.coupon.update({
      where: { id },
      data: { isDeleted: true },
    });
  }
}
