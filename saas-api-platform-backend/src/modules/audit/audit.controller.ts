import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../../core/auth/auth-guards';
import { ok, toPageResponse } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';

@ApiTags('Audit Logs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Roles('ROLE_ADMIN')
  @ApiOperation({ summary: 'Admin: paginated security audit logs' })
  async list(@Query('page') page = '0', @Query('size') size = '20') {
    const p = Math.max(0, Number(page) || 0);
    const s = Math.max(1, Number(size) || 20);
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { isDeleted: false },
        orderBy: { createdAt: 'desc' },
        skip: p * s,
        take: s,
      }),
      this.prisma.auditLog.count({ where: { isDeleted: false } }),
    ]);
    return ok(toPageResponse(items, total, p, s));
  }
}
