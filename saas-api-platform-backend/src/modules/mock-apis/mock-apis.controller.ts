import {
  All,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
} from '../../core/auth/auth-guards';
import { ok } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';

@ApiTags('Mock APIs')
@Controller()
export class MockApisController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('mock-endpoints')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List current user mock endpoints' })
  async list(@CurrentUser() user: AuthUserPayload) {
    const items = await this.prisma.mockEndpoint.findMany({
      where: { userId: user.userId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    return ok(items);
  }

  @Post('mock-endpoints')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a dynamic mock API endpoint' })
  async create(@CurrentUser() user: AuthUserPayload, @Body() body: any) {
    const rawPath = (body.path || '/sample').trim();
    const cleanPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    const created = await this.prisma.mockEndpoint.create({
      data: {
        userId: user.userId,
        name: body.name || 'Mock Endpoint',
        path: cleanPath,
        httpMethod: (body.httpMethod || 'GET').toUpperCase(),
        responseStatus: Number(body.responseStatus ?? 200),
        responseBody: body.responseBody || '{"status": "ok"}',
        responseHeaders:
          body.responseHeaders || '{"Content-Type": "application/json"}',
        isActive: true,
        createdBy: user.email,
      },
    });
    return ok(created, 'Tạo Mock Endpoint thành công');
  }

  @Patch('mock-endpoints/:id/toggle')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Toggle mock endpoint active status' })
  async toggle(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    const existing = await this.prisma.mockEndpoint.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Mock endpoint not found');
    const updated = await this.prisma.mockEndpoint.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });
    return ok(updated);
  }

  @Delete('mock-endpoints/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete mock endpoint' })
  async remove(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    const existing = await this.prisma.mockEndpoint.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Mock endpoint not found');
    await this.prisma.mockEndpoint.update({
      where: { id },
      data: { isDeleted: true },
    });
    return ok(null, 'Đã xóa Mock Endpoint');
  }

  @All('mock/*')
  @ApiOperation({ summary: 'Serve dynamic mock endpoint response' })
  async handleDynamicMock(@Req() req: Request, @Res() res: Response) {
    const idx = req.path.indexOf('/mock/');
    const dynamicPath = idx >= 0 ? req.path.slice(idx + '/mock'.length) : '/';
    const method = req.method.toUpperCase();

    const mock = await this.prisma.mockEndpoint.findFirst({
      where: {
        path: dynamicPath,
        httpMethod: method,
        isActive: true,
        isDeleted: false,
      },
    });

    if (!mock) {
      return res.status(404).json({
        error: 'Mock endpoint not found',
        path: dynamicPath,
        method,
      });
    }

    await this.prisma.mockEndpoint.update({
      where: { id: mock.id },
      data: { callCount: { increment: 1n } },
    });

    try {
      const headers = JSON.parse(mock.responseHeaders || '{}');
      for (const [k, v] of Object.entries(headers)) {
        res.setHeader(k, String(v));
      }
    } catch {
      res.setHeader('Content-Type', 'application/json');
    }

    try {
      return res.status(mock.responseStatus).json(JSON.parse(mock.responseBody));
    } catch {
      return res.status(mock.responseStatus).send(mock.responseBody);
    }
  }
}
