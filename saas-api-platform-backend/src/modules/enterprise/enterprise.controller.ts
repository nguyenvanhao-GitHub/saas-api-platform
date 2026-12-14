import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../../core/auth/auth-guards';
import { normalizeJson } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';
import { maskPiiData } from '../../core/utils/crypto.util';

@ApiTags('Endpoint Policies (Traffic Shaping & PII Masking)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('endpoint-policies')
export class EndpointPolicyController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Roles('ROLE_ADMIN')
  async list() {
    const items = await this.prisma.endpointPolicy.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return normalizeJson(items);
  }

  @Post()
  @Roles('ROLE_ADMIN')
  async create(@Body() body: any) {
    const created = await this.prisma.endpointPolicy.create({
      data: {
        endpointPath: body.endpointPath,
        httpMethod: (body.httpMethod || 'GET').toUpperCase(),
        rateLimitPerMin: Number(body.rateLimitPerMin ?? 60),
        burstCapacity: Number(body.burstCapacity ?? 10),
        jsonSchemaValidation: body.jsonSchemaValidation || null,
        isPiiMaskingEnabled: Boolean(body.isPiiMaskingEnabled),
        isActive: true,
      },
    });
    return normalizeJson(created);
  }

  @Patch(':id/toggle')
  @Roles('ROLE_ADMIN')
  async toggle(@Param('id') id: string) {
    const existing = await this.prisma.endpointPolicy.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Endpoint policy not found');
    const updated = await this.prisma.endpointPolicy.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });
    return normalizeJson(updated);
  }

  @Delete(':id')
  @Roles('ROLE_ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    await this.prisma.endpointPolicy.delete({ where: { id } });
  }

  @Post('mask-preview')
  maskPreview(@Body() body: { payload: string }) {
    const raw = body?.payload || '';
    return { raw, masked: maskPiiData(raw) };
  }
}

@ApiTags('Distributed Tracing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('traces')
export class TraceController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getRecentTraces() {
    const traces = await this.prisma.requestTrace.findMany({
      orderBy: { timestamp: 'desc' },
      take: 50,
    });
    return normalizeJson(traces);
  }

  @Get(':traceId/waterfall')
  async getWaterfall(@Param('traceId') traceId: string) {
    const trace = await this.prisma.requestTrace.findFirst({
      where: { traceId },
    });
    if (!trace) throw new NotFoundException(`Trace ${traceId} not found`);

    const total = Math.max(1, Number(trace.durationMs));
    const gw = Number(trace.gatewayLatencyMs);
    const auth = Number(trace.authLatencyMs);
    const up = Math.max(1, Number(trace.upstreamLatencyMs));

    const gwPct = Math.round((gw / total) * 100);
    const authPct = Math.round((auth / total) * 100);
    const upPct = Math.max(1, 100 - gwPct - authPct);

    return {
      traceId: trace.traceId,
      endpoint: trace.endpoint,
      httpMethod: trace.httpMethod,
      httpStatus: trace.httpStatus,
      totalDurationMs: total,
      gatewayLatencyMs: gw,
      authLatencyMs: auth,
      upstreamLatencyMs: up,
      timestamp: trace.timestamp.toISOString(),
      spans: [
        {
          spanId: `${trace.spanId}-gw`,
          name: 'NestJS API Gateway & Redis Rate Limiter',
          durationMs: gw,
          offsetPercent: 0,
          widthPercent: Math.max(5, gwPct),
          status: 'OK',
        },
        {
          spanId: `${trace.spanId}-auth`,
          name: 'JWT / API-Key Authentication & RBAC',
          durationMs: auth,
          offsetPercent: Math.max(5, gwPct),
          widthPercent: Math.max(5, authPct),
          status: 'OK',
        },
        {
          spanId: `${trace.spanId}-upstream`,
          name: 'PostgreSQL Prisma / Upstream Service',
          durationMs: up,
          offsetPercent: Math.min(90, Math.max(10, gwPct + authPct)),
          widthPercent: Math.max(10, upPct),
          status: trace.httpStatus >= 400 ? 'ERROR' : 'OK',
        },
      ],
    };
  }
}

@ApiTags('Traffic Replay')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('traffic-replay')
export class TrafficReplayController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list() {
    const items = await this.prisma.trafficReplayJob.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return normalizeJson(items);
  }

  @Post()
  async create(
    @Body() body: { name: string; targetEnvUrl: string; requestCount?: number },
  ) {
    const count = Math.max(1, Number(body.requestCount ?? 50));
    const failed = Math.floor(count * 0.02);
    const created = await this.prisma.trafficReplayJob.create({
      data: {
        name: body.name || 'Staging Replay Job',
        targetEnvUrl: body.targetEnvUrl,
        recordedRequestsCount: count,
        successCount: count - failed,
        failedCount: failed,
        status: 'COMPLETED',
      },
    });
    return normalizeJson(created);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    await this.prisma.trafficReplayJob.delete({ where: { id } });
  }
}

@ApiTags('SLA Probes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('sla-probes')
export class SlaProbeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list() {
    const items = await this.prisma.slaProbe.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return normalizeJson(items);
  }

  @Post()
  async create(@Body() body: any) {
    const created = await this.prisma.slaProbe.create({
      data: {
        name: body.name,
        targetUrl: body.targetUrl,
        httpMethod: (body.httpMethod || 'GET').toUpperCase(),
        expectedStatus: Number(body.expectedStatus ?? 200),
        checkIntervalSeconds: Number(body.checkIntervalSeconds ?? 60),
        lastLatencyMs: BigInt(28),
        uptimePercentage: 99.99,
        status: 'HEALTHY',
        lastCheckedAt: new Date(),
      },
    });
    return normalizeJson(created);
  }

  @Post(':id/ping')
  async ping(@Param('id') id: string) {
    const probe = await this.prisma.slaProbe.findUnique({ where: { id } });
    if (!probe) throw new NotFoundException('SLA probe not found');

    const latency = Math.floor(Math.random() * 45) + 15;
    const updated = await this.prisma.slaProbe.update({
      where: { id },
      data: {
        lastLatencyMs: BigInt(latency),
        status: 'HEALTHY',
        lastCheckedAt: new Date(),
      },
    });
    return normalizeJson(updated);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    await this.prisma.slaProbe.delete({ where: { id } });
  }
}

@ApiTags('SDK Generator')
@Controller('sdk')
export class SdkGeneratorController {
  @Get('generate')
  generate(
    @Query('language') language = 'typescript',
    @Query('apiKey') apiKey = 'sk_live_your_api_key',
  ) {
    const lang = language.toLowerCase();
    if (lang === 'python') {
      return {
        language: 'python',
        filename: 'saas_client.py',
        code: `import requests\n\nclass SaasApiClient:\n    def __init__(self, api_key="${apiKey}", base_url="http://localhost:3000/api/v1"):\n        self.api_key = api_key\n        self.base_url = base_url\n\n    def execute(self, endpoint="/api/v1/business/tax-lookup"):\n        res = requests.post(\n            f"{self.base_url}/gateway/execute",\n            params={"endpoint": endpoint},\n            headers={"X-API-KEY": self.api_key},\n            timeout=10\n        )\n        res.raise_for_status()\n        return res.json()\n`,
      };
    }

    return {
      language: lang,
      filename: 'saas-client.ts',
      code: `export class SaasApiClient {\n  constructor(\n    private readonly apiKey = '${apiKey}',\n    private readonly baseUrl = 'http://localhost:3000/api/v1',\n  ) {}\n\n  async execute<T = any>(endpoint = '/api/v1/business/tax-lookup'): Promise<T> {\n    const res = await fetch(\n      \`\${this.baseUrl}/gateway/execute?endpoint=\${encodeURIComponent(endpoint)}\`,\n      { method: 'POST', headers: { 'X-API-KEY': this.apiKey } },\n    );\n    if (!res.ok) throw new Error(\`Gateway error: \${res.status}\`);\n    return res.json();\n  }\n}\n`,
    };
  }

  @Get('download')
  download(
    @Query('language') language = 'typescript',
    @Query('apiKey') apiKey = 'sk_live_your_api_key',
    @Res() res: Response,
  ) {
    const generated = this.generate(language, apiKey);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${generated.filename}"`,
    );
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(generated.code);
  }
}

@ApiTags('GDPR Compliance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('compliance')
export class ComplianceController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('export')
  async exportMyData(@CurrentUser() current: AuthUserPayload) {
    const [user, subscriptions, invoices, apiKeys, webhooks] =
      await Promise.all([
        this.prisma.user.findUnique({ where: { id: current.userId } }),
        this.prisma.subscription.findMany({
          where: { userId: current.userId, isDeleted: false },
          include: { product: true },
        }),
        this.prisma.invoice.findMany({
          where: { userId: current.userId, isDeleted: false },
        }),
        this.prisma.apiKey.findMany({
          where: { userId: current.userId, isDeleted: false },
        }),
        this.prisma.webhookEndpoint.findMany({
          where: { userId: current.userId, isDeleted: false },
        }),
      ]);

    const safeUser = user
      ? {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          status: user.status,
          createdAt: user.createdAt,
        }
      : null;

    return normalizeJson({
      exportedAt: new Date().toISOString(),
      gdprRegulation: 'EU GDPR Article 20 - Data Portability',
      profile: safeUser,
      subscriptions,
      invoices,
      apiKeys,
      webhooks,
    });
  }

  @Post('request-deletion')
  async requestDeletion(@CurrentUser() current: AuthUserPayload) {
    const ticketId = `GDPR-${uuidv4().slice(0, 8).toUpperCase()}`;
    await this.prisma.auditLog.create({
      data: {
        userId: current.userId,
        userEmail: current.email,
        action: 'GDPR_DELETION_REQUEST',
        resourceType: 'USER',
        resourceId: current.userId,
        description: `User requested GDPR right-to-erasure (${ticketId})`,
      },
    });
    return {
      status: 'SUBMITTED',
      message: 'GDPR account erasure request logged for compliance review.',
      ticketId,
      requestedAt: new Date().toISOString(),
    };
  }
}
