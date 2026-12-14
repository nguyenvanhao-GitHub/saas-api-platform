import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Put,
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
import { RedisService } from '../../core/redis/redis.service';

@ApiTags('API Products')
@Controller('products')
export class ProductsController {
  private readonly cacheKey = 'cache:products:all';

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all active API products (Redis cached)' })
  async list() {
    const cached = await this.redis.getJson<any[]>(this.cacheKey);
    if (cached) {
      return ok(cached);
    }
    const items = await this.prisma.apiProduct.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: 'asc' },
    });
    await this.redis.setJson(this.cacheKey, items, 120);
    return ok(items);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get API product by ID' })
  async getById(@Param('id') id: string) {
    const item = await this.prisma.apiProduct.findFirst({
      where: { id, isDeleted: false },
    });
    if (!item) throw new NotFoundException('Không tìm thấy gói API Product');
    return ok(item);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROLE_ADMIN')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin: create API product' })
  async create(@Body() body: any) {
    const created = await this.prisma.apiProduct.create({
      data: {
        code: body.code || `API_${Date.now()}`,
        name: body.name,
        description: body.description || '',
        basePrice: Number(body.basePrice ?? 0),
        planType: body.planType || 'METERED',
        rateLimitPerMinute: Number(body.rateLimitPerMinute ?? 60),
      },
    });
    await this.redis.delByPrefix('cache:products:');
    return ok(created, 'Tạo gói API thành công');
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROLE_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: update API product' })
  async update(@Param('id') id: string, @Body() body: any) {
    const updated = await this.prisma.apiProduct.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined
          ? { description: body.description }
          : {}),
        ...(body.basePrice !== undefined
          ? { basePrice: Number(body.basePrice) }
          : {}),
        ...(body.planType !== undefined ? { planType: body.planType } : {}),
        ...(body.rateLimitPerMinute !== undefined
          ? { rateLimitPerMinute: Number(body.rateLimitPerMinute) }
          : {}),
      },
    });
    await this.redis.delByPrefix('cache:products:');
    return ok(updated, 'Cập nhật gói API thành công');
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROLE_ADMIN')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Admin: delete API product' })
  async remove(@Param('id') id: string) {
    await this.prisma.apiProduct.update({
      where: { id },
      data: { isDeleted: true },
    });
    await this.redis.delByPrefix('cache:products:');
  }
}
