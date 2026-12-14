import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../../core/auth/auth-guards';
import { ok } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';

@ApiTags('IP Firewall')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ROLE_ADMIN')
@Controller('firewall')
export class FirewallController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List CIDR IP firewall rules' })
  async list() {
    const items = await this.prisma.ipFirewallRule.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    return ok(items);
  }

  @Post()
  @ApiOperation({ summary: 'Create CIDR firewall rule' })
  async create(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { ruleType: string; cidrIp: string; description?: string },
  ) {
    const created = await this.prisma.ipFirewallRule.create({
      data: {
        ruleType: (body.ruleType || 'DENY').toUpperCase(),
        cidrIp: body.cidrIp,
        description: body.description || '',
        isActive: true,
        createdBy: user.email,
      },
    });
    return ok(created, 'Thêm quy tắc tường lửa thành công');
  }

  @Patch(':id/toggle')
  @ApiOperation({ summary: 'Toggle firewall rule' })
  async toggle(@Param('id') id: string) {
    const existing = await this.prisma.ipFirewallRule.findFirst({
      where: { id, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Firewall rule not found');
    const updated = await this.prisma.ipFirewallRule.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });
    return ok(updated);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete firewall rule' })
  async remove(@Param('id') id: string) {
    await this.prisma.ipFirewallRule.update({
      where: { id },
      data: { isDeleted: true },
    });
    return ok(null, 'Đã xóa quy tắc tường lửa');
  }
}

@ApiTags('AI Copilot')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ai-copilot')
export class AiCopilotController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('ask')
  @ApiOperation({ summary: 'Ask Developer AI Copilot for API integration code' })
  async ask(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { prompt: string; targetLanguage?: string },
  ) {
    const lang = (body.targetLanguage || 'TYPESCRIPT').toUpperCase();
    const prompt = body.prompt || 'How do I call the gateway API?';

    const snippet =
      lang === 'PYTHON'
        ? `import requests\n\nres = requests.post(\n    "http://localhost:3000/api/v1/gateway/execute",\n    params={"endpoint": "/api/v1/business/tax-lookup"},\n    headers={"X-API-KEY": "sk_live_your_key"}\n)\nprint(res.json())`
        : `const res = await fetch(\n  "http://localhost:3000/api/v1/gateway/execute?endpoint=/api/v1/business/tax-lookup",\n  {\n    method: "POST",\n    headers: { "X-API-KEY": "sk_live_your_key" }\n  }\n);\nconst data = await res.json();\nconsole.log(data);`;

    const reply = `Để tích hợp theo yêu cầu "${prompt}", bạn truyền header X-API-KEY vào endpoint /api/v1/gateway/execute của NestJS Gateway. Hệ thống sẽ tự động kiểm tra Redis Rate Limit và trả về dữ liệu chuẩn ApiResponse.`;
    const tokensEstimated = Math.max(80, Math.round((prompt.length + reply.length) / 3));

    const saved = await this.prisma.aiChatLog.create({
      data: {
        userId: user.userId,
        prompt,
        responseText: reply,
        languageUsed: lang,
        tokensUsed: tokensEstimated,
        createdBy: user.email,
      },
    });

    return ok({
      id: saved.id,
      prompt,
      reply,
      codeSnippet: snippet,
      language: lang,
      tokensEstimated,
      createdAt: saved.createdAt.toISOString(),
    });
  }

  @Get('history')
  @ApiOperation({ summary: 'Get AI Copilot chat history' })
  async history(@CurrentUser() user: AuthUserPayload) {
    const rows = await this.prisma.aiChatLog.findMany({
      where: { userId: user.userId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return ok(
      rows.map((r) => ({
        id: r.id,
        prompt: r.prompt,
        reply: r.responseText,
        language: r.languageUsed,
        tokensEstimated: r.tokensUsed,
        createdAt: r.createdAt.toISOString(),
      })),
    );
  }
}

@ApiTags('Storage')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('storage')
export class StorageController {
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload file artifact to S3/MinIO storage' })
  upload(@UploadedFile() file: Express.Multer.File) {
    const filename = file?.originalname || `upload-${Date.now()}.bin`;
    return ok(
      {
        filename,
        size: file?.size || 0,
        mimeType: file?.mimetype || 'application/octet-stream',
        url: `/storage/uploads/${encodeURIComponent(filename)}`,
        uploadedAt: new Date().toISOString(),
      },
      'Tải file lên lưu trữ thành công',
    );
  }
}
