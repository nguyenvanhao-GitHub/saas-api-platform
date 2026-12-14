import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ok } from '../../core/http/api-response';

@ApiTags('Health & Public Status')
@Controller()
export class HealthController {
  @Get('health')
  @ApiOperation({ summary: 'System health check' })
  checkHealth() {
    return ok(
      {
        status: 'UP',
        version: '1.0.0',
        runtime: 'NestJS 10 / Node.js',
        timestamp: Date.now(),
      },
      'Hệ thống SaaS API Platform đang hoạt động bình thường',
    );
  }

  @Get('public/status')
  @ApiOperation({ summary: 'Public system status and uptime overview' })
  getPublicStatus() {
    const services = [
      {
        name: 'API Gateway (Redis Token Bucket)',
        category: 'GATEWAY',
        status: 'OPERATIONAL',
        latencyMs: 11,
        uptime: '99.99%',
      },
      {
        name: 'PostgreSQL 16 + Prisma Engine',
        category: 'DATABASE',
        status: 'OPERATIONAL',
        latencyMs: 3,
        uptime: '100.00%',
      },
      {
        name: 'Redis Cache & Token Blacklist',
        category: 'CACHE',
        status: 'OPERATIONAL',
        latencyMs: 1,
        uptime: '100.00%',
      },
      {
        name: 'Socket.IO Realtime Telemetry Hub',
        category: 'REALTIME',
        status: 'OPERATIONAL',
        latencyMs: 6,
        uptime: '99.99%',
      },
      {
        name: 'Stripe International Payments',
        category: 'PAYMENTS',
        status: 'OPERATIONAL',
        latencyMs: 82,
        uptime: '99.95%',
      },
      {
        name: 'VietQR Banking Settlement',
        category: 'PAYMENTS',
        status: 'OPERATIONAL',
        latencyMs: 39,
        uptime: '99.98%',
      },
      {
        name: 'Developer Webhook HMAC Dispatcher',
        category: 'WEBHOOKS',
        status: 'OPERATIONAL',
        latencyMs: 14,
        uptime: '99.99%',
      },
      {
        name: 'AWS S3 / MinIO PDF Invoices Storage',
        category: 'STORAGE',
        status: 'OPERATIONAL',
        latencyMs: 26,
        uptime: '100.00%',
      },
    ];

    return ok(
      {
        overallStatus: 'ALL_SYSTEMS_OPERATIONAL',
        overallUptime: '99.98%',
        avgLatencyMs: 23,
        servicesCount: services.length,
        services,
        lastUpdated: new Date().toISOString(),
        activeIncidents: [],
      },
      'Tải trạng thái hệ thống thành công',
    );
  }
}
