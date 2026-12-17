import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { IncomingHttpHeaders } from 'http';
import { Readable } from 'stream';
import { AppException } from '../../../shared/http/app-exception';
import { RedisService } from '../../../shared/redis/redis.service';
import { maskPiiData } from '../../../shared/utils/crypto.util';
import { ApiKeyRules } from '../domain/api-key.rules';
import { CidrMatcherRules } from '../domain/cidr-matcher.rules';
import { CircuitBreakerRegistry } from '../domain/circuit-breaker';
import {
  buildUpstreamUrl,
  InvalidPathError,
  normalizeProxyPath,
  pickPolicy,
} from '../domain/path.rules';
import { GatewayConfigRepository } from '../infrastructure/gateway-config.repository';
import {
  HeaderMap,
  RATE_LIMITER,
  RateLimiter,
  UPSTREAM_CLIENT,
  UpstreamClient,
  UpstreamError,
} from './ports';

export const CIRCUIT_BREAKERS = Symbol('CIRCUIT_BREAKERS');

const MAX_REQUEST_BYTES = 10 * 1024 * 1024;
/** Responses that must be inspected (masking, caching) are buffered up to this size. */
const MAX_BUFFERED_BYTES = 1024 * 1024;

/** RFC 7230 hop-by-hop headers: meaningful for one connection only, never forwarded. */
const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
]);
const STRIPPED_REQUEST = new Set([
  'x-api-key',
  'cookie',
  'x-forwarded-for',
  'x-forwarded-proto',
  'x-forwarded-host',
]);
const STRIPPED_RESPONSE = new Set(['set-cookie']);

export interface ProxyInput {
  orgSlug: string;
  apiSlug: string;
  /** Raw (still URL-encoded) path after /gw/{org}/{api}. */
  rawPath: string;
  search: string;
  method: string;
  headers: IncomingHttpHeaders;
  body: Readable;
  clientIp: string;
  requestId: string;
  protocol: string;
}

export interface ProxyOutput {
  status: number;
  headers: Record<string, string | string[]>;
  body: Readable | Buffer;
  cache: 'HIT' | 'MISS' | 'BYPASS';
}

/**
 * Filled in step by step while the request moves through the pipeline, so the
 * caller can record a trace even when a later step rejects the request.
 */
export interface ProxyTrace {
  startedAt: number;
  organizationId?: string;
  upstreamApiId?: string;
  apiKeyId?: string;
  /** The DENY rule that rejected the request, so its hit counter can be bumped. */
  firewallRuleId?: string;
  path?: string;
  authMs?: number;
  /** Time spent inside the gateway before the upstream call started. */
  preUpstreamMs?: number;
}

interface CachedResponse {
  status: number;
  headers: Record<string, string | string[]>;
  body: string; // base64
}

@Injectable()
export class ProxyService {
  constructor(
    private readonly config: GatewayConfigRepository,
    private readonly redis: RedisService,
    @Inject(RATE_LIMITER) private readonly limiter: RateLimiter,
    @Inject(UPSTREAM_CLIENT) private readonly upstream: UpstreamClient,
    @Inject(CIRCUIT_BREAKERS) private readonly breakers: CircuitBreakerRegistry,
  ) {}

  async handle(input: ProxyInput, trace: ProxyTrace): Promise<ProxyOutput> {
    // 1. Route ------------------------------------------------------------
    const route = await this.config.route(input.orgSlug, input.apiSlug);
    if (!route) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'GATEWAY_ROUTE_NOT_FOUND',
        'Không tìm thấy API trên gateway',
      );
    }
    trace.organizationId = route.organizationId;
    trace.upstreamApiId = route.api.id;
    // Known early so a request rejected by the firewall, the key check or the
    // rate limit is still traced with the path it asked for. Step 5 validates it.
    trace.path = safePath(input.rawPath);

    // 2. Firewall (platform rules + the organization's own) ---------------
    const verdict = CidrMatcherRules.evaluate(
      input.clientIp,
      await this.config.firewallRules(route.organizationId),
    );
    if (!verdict.allowed) {
      trace.firewallRuleId = verdict.matchedRuleId;
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'IP_BLOCKED',
        'Địa chỉ IP bị chặn bởi tường lửa',
      );
    }

    // 3. API key ------------------------------------------------------------
    const rawKey = input.headers['x-api-key'];
    const presented = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    if (!presented) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'API_KEY_MISSING', 'Thiếu header X-API-KEY');
    }
    const key = ApiKeyRules.looksValid(presented)
      ? await this.config.apiKey(ApiKeyRules.hash(presented))
      : null;
    // Keys of another organization look exactly like unknown keys.
    if (!key || !key.isActive || key.organizationId !== route.organizationId) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'API_KEY_INVALID', 'API key không hợp lệ');
    }
    if (ApiKeyRules.isExpired(key.expiresAt)) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'API_KEY_EXPIRED', 'API key đã hết hạn');
    }
    trace.apiKeyId = key.id;
    if (!ApiKeyRules.allowsApi(key.allowedApis, route.api.slug)) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'API_KEY_SCOPE',
        'API key không được phép gọi API này',
      );
    }
    if (!ApiKeyRules.allowsIp(key.ipWhitelist, input.clientIp)) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'API_KEY_IP_NOT_ALLOWED',
        'IP không nằm trong danh sách cho phép của key',
      );
    }
    trace.authMs = Date.now() - trace.startedAt;

    // 4. Rate limit: the stricter of the key's and the API's limit ---------
    const rate = await this.limiter.consume(
      `${key.id}:${route.api.id}`,
      Math.min(key.rateLimitPerMinute, route.api.rateLimitPerMinute),
    );
    const rateHeaders = {
      'X-RateLimit-Limit': String(rate.limit),
      'X-RateLimit-Remaining': String(rate.remaining),
    };
    if (!rate.allowed) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        'RATE_LIMITED',
        'Vượt quá giới hạn tần suất gọi API',
        {
          ...rateHeaders,
          'Retry-After': String(rate.retryAfterSeconds),
        },
      );
    }

    // 5. Request shape -------------------------------------------------------
    const contentLength = Number(input.headers['content-length'] ?? 0);
    if (contentLength > MAX_REQUEST_BYTES) {
      throw new AppException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'PAYLOAD_TOO_LARGE',
        'Request body vượt quá 10 MB',
      );
    }
    let path: string;
    try {
      path = normalizeProxyPath(input.rawPath);
    } catch (error) {
      if (error instanceof InvalidPathError) {
        throw new AppException(HttpStatus.BAD_REQUEST, 'INVALID_PATH', error.message);
      }
      throw error;
    }
    trace.path = path;

    const policy = pickPolicy(await this.config.policies(route.api.id), input.method, path);
    const maskPii = policy?.isPiiMaskingEnabled ?? false;
    const cacheable = input.method === 'GET' && route.api.cacheTtlSeconds > 0;
    const cacheKey = cacheable
      ? `gwc:${route.api.id}:${createHash('sha1').update(`${path}?${input.search}`).digest('hex')}`
      : null;

    // 6. Response cache -------------------------------------------------------
    if (cacheKey) {
      const hit = await this.redis.getJson<CachedResponse>(cacheKey);
      if (hit) {
        trace.preUpstreamMs = Date.now() - trace.startedAt;
        return {
          status: hit.status,
          headers: { ...hit.headers, ...rateHeaders },
          body: Buffer.from(hit.body, 'base64'),
          cache: 'HIT',
        };
      }
    }

    // 7. Circuit breaker -----------------------------------------------------
    const breaker = this.breakers.get(route.api.id);
    const permit = breaker.tryAcquire();
    if (!permit.allowed) {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'UPSTREAM_CIRCUIT_OPEN',
        'Upstream đang gặp sự cố, vui lòng thử lại sau',
        {
          'Retry-After': String(Math.ceil(permit.retryAfterMs / 1000)),
        },
      );
    }

    // 8. Forward ---------------------------------------------------------------
    const mustInspect = maskPii || cacheable;
    trace.preUpstreamMs = Date.now() - trace.startedAt;
    let response;
    try {
      response = await this.upstream.send({
        url: buildUpstreamUrl(route.api.baseUrl, path, input.search),
        method: input.method,
        headers: this.requestHeaders(input, route.organizationSlug, mustInspect),
        body: ['GET', 'HEAD'].includes(input.method) ? undefined : input.body,
        timeoutMs: route.api.timeoutMs,
      });
    } catch (error) {
      breaker.onFailure();
      throw this.toGatewayError(error);
    }
    if (response.status >= 500) breaker.onFailure();
    else breaker.onSuccess();

    const headers: Record<string, string | string[]> = {
      ...this.responseHeaders(response.headers),
      ...rateHeaders,
    };

    // 9. Inspect (mask / cache) or stream straight through ----------------------
    const contentType = String(response.headers['content-type'] ?? '');
    const declaredLength = Number(response.headers['content-length'] ?? 0);
    const inspectable =
      /json|text|xml/.test(contentType) &&
      !response.headers['content-encoding'] &&
      declaredLength <= MAX_BUFFERED_BYTES;

    if (!mustInspect || !inspectable) {
      return { status: response.status, headers, body: response.body, cache: 'BYPASS' };
    }

    let body = await readUpTo(response.body, MAX_BUFFERED_BYTES);
    if (maskPii) {
      body = Buffer.from(maskPiiData(body.toString('utf8')), 'utf8');
    }
    delete headers['content-length'];

    if (cacheKey && response.status === 200) {
      await this.redis.setJson(
        cacheKey,
        {
          status: response.status,
          headers: this.responseHeaders(response.headers),
          body: body.toString('base64'),
        } satisfies CachedResponse,
        route.api.cacheTtlSeconds,
      );
    }
    return { status: response.status, headers, body, cache: cacheKey ? 'MISS' : 'BYPASS' };
  }

  private requestHeaders(input: ProxyInput, orgSlug: string, identityEncoding: boolean): HeaderMap {
    const headers: HeaderMap = {};
    for (const [name, value] of Object.entries(input.headers)) {
      const lower = name.toLowerCase();
      if (value === undefined || HOP_BY_HOP.has(lower) || STRIPPED_REQUEST.has(lower)) continue;
      headers[lower] = value;
    }
    headers['x-forwarded-for'] = input.clientIp;
    headers['x-forwarded-proto'] = input.protocol;
    headers['x-request-id'] = input.requestId;
    headers['x-gateway-organization'] = orgSlug;
    // We must read the body to mask or cache it, so ask for it uncompressed.
    if (identityEncoding) headers['accept-encoding'] = 'identity';
    return headers;
  }

  private responseHeaders(upstream: HeaderMap): Record<string, string | string[]> {
    const headers: Record<string, string | string[]> = {};
    for (const [name, value] of Object.entries(upstream)) {
      const lower = name.toLowerCase();
      if (value === undefined || HOP_BY_HOP.has(lower) || STRIPPED_RESPONSE.has(lower)) continue;
      headers[lower] = value;
    }
    return headers;
  }

  private toGatewayError(error: unknown): AppException {
    if (error instanceof UpstreamError) {
      if (error.kind === 'timeout') {
        return new AppException(
          HttpStatus.GATEWAY_TIMEOUT,
          'UPSTREAM_TIMEOUT',
          'Upstream không phản hồi kịp thời gian chờ',
        );
      }
      if (error.kind === 'blocked') {
        return new AppException(
          HttpStatus.BAD_GATEWAY,
          'UPSTREAM_BLOCKED',
          'Upstream trỏ tới địa chỉ không được phép',
        );
      }
    }
    return new AppException(
      HttpStatus.BAD_GATEWAY,
      'UPSTREAM_UNAVAILABLE',
      'Không kết nối được tới upstream',
    );
  }
}

function safePath(rawPath: string): string | undefined {
  try {
    return normalizeProxyPath(rawPath);
  } catch {
    return undefined;
  }
}

async function readUpTo(stream: Readable, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > limit) {
      stream.destroy();
      throw new AppException(
        HttpStatus.BAD_GATEWAY,
        'UPSTREAM_RESPONSE_TOO_LARGE',
        'Phản hồi upstream quá lớn để xử lý',
      );
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}
