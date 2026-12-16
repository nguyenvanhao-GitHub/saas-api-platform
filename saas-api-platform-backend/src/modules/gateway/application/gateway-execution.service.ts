import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { User } from '@prisma/client';
import { randomUUID as uuidv4 } from 'crypto';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { maskPiiData } from '../../../shared/utils/crypto.util';
import { TelemetryMongoService } from '../../observability/telemetry/telemetry-mongo.service';
import { CidrMatcherRules } from '../domain/cidr-matcher.rules';

@Injectable()
export class GatewayExecutionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly events: RealtimeGateway,
    private readonly telemetryMongo: TelemetryMongoService,
  ) {}

  async executeApi(apiKey: string, endpoint = '/v1/data/query', clientIp = '127.0.0.1') {
    const startMs = Date.now();
    if (!apiKey) {
      throw new UnauthorizedException('Thiếu Header X-API-KEY');
    }

    // 1. Enforce active CIDR IP Firewall rules
    if (this.prisma.ipFirewallRule?.findMany) {
      const firewallRules = await this.prisma.ipFirewallRule
        .findMany({ where: { isActive: true, isDeleted: false } })
        .catch(() => []);
      const fwDecision = CidrMatcherRules.evaluate(clientIp, firewallRules);
      if (!fwDecision.allowed && fwDecision.matchedRuleId) {
        this.prisma.ipFirewallRule
          .update({
            where: { id: fwDecision.matchedRuleId },
            data: { blockedHits: { increment: 1n } },
          })
          .catch(() => undefined);
        this.events.emitGatewayLog({
          id: uuidv4(),
          timestamp: new Date().toLocaleTimeString(),
          level: 'ERROR',
          method: 'POST',
          path: endpoint,
          status: 403,
          latencyMs: Math.max(1, Date.now() - startMs),
          ip: clientIp,
        });
        throw new ForbiddenException(
          `IP ${CidrMatcherRules.normalizeIp(clientIp)} bị chặn bởi tường lửa CIDR`,
        );
      }
    }

    let maxAllowedPerMinute = 60;
    let user: User | null = null;

    const keyRecord = await this.prisma.apiKey.findFirst({
      where: { apiKey, isDeleted: false },
    });

    if (keyRecord) {
      if (!keyRecord.isActive) {
        throw new UnauthorizedException('API Key đã bị tạm dừng hoạt động');
      }
      if (keyRecord.expiresAt && keyRecord.expiresAt < new Date()) {
        throw new UnauthorizedException('API Key đã hết hạn sử dụng');
      }
      maxAllowedPerMinute = keyRecord.rateLimitPerMinute || 60;
      await this.prisma.apiKey.update({
        where: { id: keyRecord.id },
        data: { lastUsedAt: new Date() },
      });
      user = await this.prisma.user.findUnique({
        where: { id: keyRecord.userId },
      });
    } else {
      user = await this.prisma.user.findFirst({
        where: { apiKey, isDeleted: false },
      });
    }

    if (!user || user.isDeleted || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('API Key không hợp lệ hoặc tài khoản bị khóa');
    }

    const currentMinute = Math.floor(Date.now() / 60000);
    const rateKey = `ratelimit:${user.id}:${currentMinute}`;
    const totalKey = `telemetry:total:${user.id}`;

    const requestsThisMinute = await this.redis.incr(rateKey, 120);
    if (requestsThisMinute > maxAllowedPerMinute) {
      this.events.emitGatewayLog({
        id: uuidv4(),
        timestamp: new Date().toLocaleTimeString(),
        level: 'WARN',
        method: 'POST',
        path: `/api/v1/gateway/execute?endpoint=${endpoint}`,
        status: 429,
        latencyMs: Math.max(1, Date.now() - startMs),
        ip: clientIp,
      });
      throw new HttpException(
        `Rate limit exceeded (${maxAllowedPerMinute} req/phút)`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await this.redis.incr(totalKey);

    let payload: unknown = this.executeCommercialCatalog(endpoint);

    // 2. Apply Endpoint Policy PII Masking if configured
    if (this.prisma.endpointPolicy?.findFirst) {
      const policy = await this.prisma.endpointPolicy
        .findFirst({ where: { endpointPath: endpoint, isActive: true } })
        .catch(() => null);
      if (policy?.isPiiMaskingEnabled) {
        payload = JSON.parse(maskPiiData(JSON.stringify(payload)));
      }
    }

    // 3. Evaluate Usage Alert thresholds automatically
    if (this.prisma.usageAlert?.findMany) {
      const usagePercent = Math.round(
        (requestsThisMinute / Math.max(1, maxAllowedPerMinute)) * 100,
      );
      const alerts = await this.prisma.usageAlert
        .findMany({
          where: { userId: user.id, isDeleted: false, isTriggered: false },
        })
        .catch(() => []);
      for (const alert of alerts) {
        if (usagePercent >= alert.thresholdPercentage) {
          this.prisma.usageAlert
            .update({
              where: { id: alert.id },
              data: { isTriggered: true, lastTriggeredAt: new Date() },
            })
            .catch(() => undefined);
          this.events.emitNotification(user.id, {
            event: 'quota:alert',
            thresholdPercentage: alert.thresholdPercentage,
            currentPercent: usagePercent,
          });
        }
      }
    }

    const durationMs = Date.now() - startMs;

    // Record distributed trace asynchronously (safe no-throw)
    this.prisma.requestTrace
      .create({
        data: {
          traceId: `tr_${uuidv4().replace(/-/g, '').slice(0, 16)}`,
          spanId: `sp_${uuidv4().replace(/-/g, '').slice(0, 12)}`,
          serviceName: 'saas-nestjs-gateway',
          endpoint,
          httpMethod: 'POST',
          httpStatus: 200,
          durationMs: BigInt(durationMs),
          gatewayLatencyMs: BigInt(3),
          authLatencyMs: BigInt(4),
          upstreamLatencyMs: BigInt(Math.max(1, durationMs - 7)),
        },
      })
      .catch(() => undefined);

    this.events.emitGatewayLog({
      id: uuidv4(),
      timestamp: new Date().toLocaleTimeString(),
      level: 'INFO',
      method: 'POST',
      path: endpoint,
      status: 200,
      latencyMs: durationMs,
      ip: clientIp,
    });

    this.telemetryMongo
      .recordEvent({
        userId: user.id,
        userEmail: user.email,
        endpoint,
        method: 'POST',
        statusCode: 200,
        latencyMs: durationMs,
        clientIp,
      })
      .catch(() => undefined);

    return {
      apiKey,
      userEmail: user.email,
      endpoint,
      requestsThisMinute,
      rateLimitPerMinute: maxAllowedPerMinute,
      remainingQuota: Math.max(0, maxAllowedPerMinute - requestsThisMinute),
      timestamp: new Date().toISOString(),
      data: payload,
    };
  }

  async getUserStats(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDeleted) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const currentMinute = Math.floor(Date.now() / 60000);
    const currentReqStr = await this.redis.get(`ratelimit:${user.id}:${currentMinute}`);
    const totalReqStr = await this.redis.get(`telemetry:total:${user.id}`);

    const requestsThisMinute = Number(currentReqStr || '0');
    const totalRequestsUsed = Number(totalReqStr || '0');
    const rateLimitPerMinute = 60;

    return {
      userId: user.id,
      email: user.email,
      apiKey: user.apiKey || '',
      totalRequestsUsed,
      requestsThisMinute,
      rateLimitPerMinute,
      remainingQuotaThisMinute: Math.max(0, rateLimitPerMinute - requestsThisMinute),
    };
  }

  private executeCommercialCatalog(endpoint: string) {
    const ep = (endpoint || '/v1/data/query').toLowerCase();

    if (ep.includes('tax-lookup') || ep.includes('mst')) {
      return {
        service: 'Tra Cứu Mã Số Thuế & Doanh Nghiệp Quốc Gia',
        taxCode: '0108999888',
        companyName: 'CÔNG TY CỔ PHẦN CÔNG NGHỆ SAAS VIỆT NAM',
        shortName: 'SAAS TECH',
        address: 'Quận Hoàng Mai, Hà Nội',
        status: 'Đang hoạt động',
        mainIndustry: '6201 - Lập trình máy vi tính và Dịch vụ CNTT',
      };
    }

    if (ep.includes('bank-lookup') || ep.includes('bin-lookup')) {
      return {
        service: 'Tra Cứu Mã BIN & Danh Sách Ngân Hàng NAPAS VietQR',
        bankCode: 'VCB',
        bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
        bin: '970436',
        vietQrSupported: true,
      };
    }

    if (ep.includes('generate-content') || ep.includes('ai-content')) {
      return {
        service: 'AI Content Marketing & SEO Generator',
        generatedTitle: '5 Bước Tối Ưu Hóa API Gateway NestJS & Redis Chịu Tải Cao',
        summary: 'Kết hợp NestJS, Redis Token Bucket Rate Limiting, Prisma và Socket.IO Realtime.',
        seoKeywords: ['NestJS', 'Redis Rate Limiting', 'API Gateway', 'VietQR'],
        aiModel: 'SaaS-AI-Engine-v2.5',
      };
    }

    if (ep.includes('sentiment')) {
      return {
        service: 'AI Phân Tích Cảm Xúc Khách Hàng',
        sentiment: 'POSITIVE',
        confidenceScore: 0.985,
        detectedEmotions: { satisfaction: 0.95, loyalty: 0.88 },
      };
    }

    if (ep.includes('ocr')) {
      return {
        service: 'AI OCR Trích Xuất Thông Tin CCCD',
        idNumber: '001095012345',
        fullName: 'NGUYỄN VĂN A',
        dateOfBirth: '1995-10-25',
        cardType: 'CCCD Gắn Chip',
      };
    }

    if (ep.includes('exchange-rates') || ep.includes('gold-price')) {
      return {
        service: 'Tỷ Giá Ngoại Tệ & Giá Vàng SJC Realtime',
        baseCurrency: 'VND',
        exchangeRates: {
          USD_VND: 25450,
          EUR_VND: 27680,
          JPY_VND: 168.5,
        },
        goldPriceSJC: { buyPriceVND: 88500000, sellPriceVND: 90500000 },
        updatedAt: new Date().toISOString(),
      };
    }

    if (ep.includes('crypto')) {
      return {
        service: 'Dữ Liệu Giá Tiền Điện Tử Realtime',
        marketSummary: {
          BTC_USD: { price: 67850, change24h: '+3.45%' },
          ETH_USD: { price: 3520, change24h: '+2.12%' },
          SOL_USD: { price: 168.5, change24h: '+5.80%' },
        },
        updatedAt: new Date().toISOString(),
      };
    }

    if (ep.includes('traffic-fine') || ep.includes('phat-nguoi')) {
      return {
        service: 'Tra Cứu Phạt Nguội Phương Tiện Giao Thông',
        plateNumber: '30A-999.88',
        status: 'CHƯA NỘP PHẠT',
        violations: [
          {
            location: 'Hà Nội',
            behavior: 'Chạy quá tốc độ quy định',
            fineAmountVND: 4000000,
          },
        ],
      };
    }

    if (ep.includes('vietnam-provinces') || ep.includes('geo')) {
      return {
        service: 'Danh Mục Đơn Vị Hành Chính Việt Nam',
        provinceCode: '01',
        provinceName: 'Thành phố Hà Nội',
        totalDistricts: 30,
      };
    }

    if (ep.includes('sms-otp') || ep.includes('telecom') || ep.includes('otp')) {
      return {
        service: 'Cổng Gửi Tin Nhắn SMS Brandname & OTP',
        recipientPhone: '0988776655',
        otpCode: '892156',
        status: 'DELIVERED_SUCCESS',
        deliveryLatencyMs: 310,
      };
    }

    return {
      service: 'General Data Query Service',
      status: 'SUCCESS',
      message: 'Dữ liệu truy vấn hợp lệ từ SaaS API Platform (NestJS Gateway)',
      latencyMs: 12,
    };
  }
}
