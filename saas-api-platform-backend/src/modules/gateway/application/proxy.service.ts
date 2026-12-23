import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { IncomingHttpHeaders } from 'http';
import { Readable, Transform } from 'stream';
import { AppException } from '../../../shared/http/app-exception';
import { CacheRedisService } from '../../../shared/redis/redis.service';
import { maskResponse } from '../domain/mask-response';
import { ApiKeyRules } from '../domain/api-key.rules';
import { CidrMatcherRules } from '../domain/cidr-matcher.rules';
import { CircuitBreakerRegistry } from '../domain/circuit-breaker';
import {
  buildUpstreamUrl,
  InvalidPathError,
  normalizeProxyPath,
  pickPolicy,
} from '../domain/path.rules';
import { CachedRoute, GatewayConfigRepository } from '../infrastructure/gateway-config.repository';
import {
  HeaderMap,
  RATE_LIMITER,
  RateLimiter,
  UPSTREAM_CLIENT,
  UpstreamClient,
  UpstreamError,
} from './ports';
import { t } from '../../../shared/i18n/translate';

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
  // The body is already on its way and undici refuses to send this one.
  'expect',
]);
const STRIPPED_REQUEST = new Set([
  'x-api-key',
  'cookie',
  'x-forwarded-for',
  'x-forwarded-proto',
  'x-forwarded-host',
]);
/** The ids belong to the gateway: support finds the trace of a call by them. */
const STRIPPED_RESPONSE = new Set(['set-cookie', 'x-request-id', 'x-correlation-id']);
/**
 * Headers that describe the caller, its browser or one trace, not the content it
 * asks for. They differ between callers, so a cache key holding them would keep one
 * copy per client. An upstream whose answer does depend on one of them says so in
 * `Vary`, and such a response is never stored. Any header not listed here still
 * separates entries.
 */
const CACHE_NEUTRAL_HEADERS =
  /^(x-forwarded-for|x-real-ip|forwarded|via|user-agent|referer|dnt|priority|upgrade-insecure-requests|sec-(ch|fetch|gpc).*|x-(request|correlation|amzn-trace|cloud-trace)-(id|context)|traceparent|tracestate|baggage|b3|x-b3-.*)$/;

/**
 * How far the client got with its request body:
 * - `complete`: all of it arrived;
 * - `aborted`: the client disconnected halfway;
 * - `waiting`: everything received was forwarded and the client owes the rest;
 * - `sending`: received bytes are still waiting for the upstream to take them.
 */
export type ClientUpload = 'complete' | 'aborted' | 'waiting' | 'sending';

export interface ProxyInput {
  orgSlug: string;
  apiSlug: string;
  /** Raw (still URL-encoded) path after /gw/{org}/{api}. */
  rawPath: string;
  search: string;
  method: string;
  headers: IncomingHttpHeaders;
  body: Readable;
  /** Asked only when forwarding failed, to tell the client's fault from the upstream's. */
  upload?: () => ClientUpload;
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
    private readonly cache: CacheRedisService,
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
        t('proxy.api_not_found'),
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
      throw new AppException(HttpStatus.FORBIDDEN, 'IP_BLOCKED', t('proxy.ip_blocked'));
    }

    // 3. API key ------------------------------------------------------------
    const rawKey = input.headers['x-api-key'];
    const presented = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    if (!presented) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'API_KEY_MISSING', t('proxy.key_missing'));
    }
    const key = ApiKeyRules.looksValid(presented)
      ? await this.config.apiKey(ApiKeyRules.hash(presented))
      : null;
    // Keys of another organization look exactly like unknown keys.
    if (!key || !key.isActive || key.organizationId !== route.organizationId) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'API_KEY_INVALID', t('proxy.key_invalid'));
    }
    if (ApiKeyRules.isExpired(key.expiresAt)) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'API_KEY_EXPIRED', t('proxy.key_expired'));
    }
    trace.apiKeyId = key.id;
    if (!ApiKeyRules.allowsApi(key.allowedApis, route.api.slug)) {
      throw new AppException(HttpStatus.FORBIDDEN, 'API_KEY_SCOPE', t('proxy.key_api_forbidden'));
    }
    if (!ApiKeyRules.allowsIp(key.ipWhitelist, input.clientIp)) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'API_KEY_IP_NOT_ALLOWED',
        t('proxy.key_ip_forbidden'),
      );
    }
    // Only somebody with a valid key learns that the organization is suspended.
    if (route.suspended) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'ORGANIZATION_SUSPENDED',
        t('proxy.organization_suspended'),
      );
    }
    trace.authMs = Date.now() - trace.startedAt;

    // 4. Rate limit: the stricter of the key's and the API's limit ---------
    let rate = await this.limiter.consume(
      `${key.id}:${route.api.id}`,
      Math.min(key.rateLimitPerMinute, route.api.rateLimitPerMinute),
    );
    if (rate.allowed && route.planRpm) {
      const plan = await this.limiter.consume('org:' + route.organizationId, route.planRpm);
      if (!plan.allowed || plan.remaining < rate.remaining) rate = plan;
    }
    const rateHeaders = {
      'X-RateLimit-Limit': String(rate.limit),
      'X-RateLimit-Remaining': String(rate.remaining),
    };
    if (!rate.allowed) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        'RATE_LIMITED',
        t('proxy.rate_limited'),
        {
          ...rateHeaders,
          'Retry-After': String(rate.retryAfterSeconds),
        },
      );
    }

    // From here on every answer, errors included, says what is left of the allowance.
    try {
      return await this.forward(input, trace, route, rateHeaders);
    } catch (error) {
      if (error instanceof AppException) Object.assign(error.headers, rateHeaders);
      throw error;
    }
  }

  private async forward(
    input: ProxyInput,
    trace: ProxyTrace,
    route: CachedRoute,
    rateHeaders: Record<string, string>,
  ): Promise<ProxyOutput> {
    // 5. Request shape -------------------------------------------------------
    const contentLength = Number(input.headers['content-length'] ?? 0);
    if (contentLength > MAX_REQUEST_BYTES) throw bodyTooLarge();
    // Any method may carry a body (searches with GET, bulk DELETE). Without one, none
    // is announced to the upstream.
    const chunked = input.headers['transfer-encoding'] !== undefined;
    const hasRequestBody = chunked || contentLength > 0;
    let path: string;
    try {
      path = normalizeProxyPath(input.rawPath);
    } catch (error) {
      if (error instanceof InvalidPathError) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          'INVALID_PATH',
          t(`proxy.path_${error.reason}`),
        );
      }
      throw error;
    }
    trace.path = path;

    const policy = pickPolicy(await this.config.policies(route.api.id), input.method, path);
    const maskPii = policy?.isPiiMaskingEnabled ?? false;
    // Cache only safe GET variants. No credentials or raw request values in Redis keys.
    // Every caller of the organization shares an entry: access is checked above and the
    // upstream sees neither the key nor its scope, so its answer cannot depend on them.
    const cacheable =
      input.method === 'GET' &&
      !hasRequestBody &&
      route.api.cacheTtlSeconds > 0 &&
      !input.headers.authorization &&
      !input.headers.cookie &&
      !input.headers.range &&
      !input.headers['cache-control'] &&
      !input.headers.pragma &&
      !Object.keys(input.headers).some((h) => h.startsWith('if-'));
    const cacheKey = cacheable
      ? 'gwc:v6:' +
        route.api.id +
        ':' +
        createHash('sha256')
          .update(
            JSON.stringify([
              route.api.baseUrl,
              path,
              input.search,
              policy?.id,
              maskPii,
              // Partition by the headers that can change the content, including
              // custom tenant or locale headers.
              Object.entries(this.requestHeaders(input, route.organizationSlug, true))
                .filter(([name]) => !CACHE_NEUTRAL_HEADERS.test(name))
                .sort(([a], [b]) => a.localeCompare(b)),
              route.api.cacheTtlSeconds,
            ]),
          )
          .digest('hex')
      : null;

    // 6. Response cache -------------------------------------------------------
    if (cacheKey) {
      // The cache only saves work: without it the call goes to the upstream.
      const hit = await this.cache.getJson<CachedResponse>(cacheKey).catch(() => null);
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
        t('proxy.circuit_open'),
        {
          'Retry-After': String(Math.ceil(permit.retryAfterMs / 1000)),
        },
      );
    }

    // 8. Forward ---------------------------------------------------------------
    const mustInspect = maskPii || cacheable;
    trace.preUpstreamMs = Date.now() - trace.startedAt;
    // The length of a chunked body is known only once it has all arrived.
    const metered = chunked ? limitBody(input.body, MAX_REQUEST_BYTES) : undefined;
    let response;
    try {
      response = await this.upstream.send({
        url: buildUpstreamUrl(route.api.baseUrl, path, input.search),
        method: input.method,
        headers: this.requestHeaders(input, route.organizationSlug, mustInspect),
        body: hasRequestBody ? (metered?.body ?? input.body) : undefined,
        timeoutMs: route.api.timeoutMs,
      });
    } catch (error) {
      if (metered?.exceeded()) {
        breaker.onAbandoned();
        throw bodyTooLarge();
      }
      let upload = input.upload?.();
      if (upload === 'waiting' && metered?.holdsData()) upload = 'sending';
      if (causedByClient(error, upload)) breaker.onAbandoned();
      else breaker.onFailure();
      throw this.toGatewayError(error);
    }
    if (response.status >= 500) breaker.onFailure();
    else breaker.onSuccess();

    const upstreamHeaders = endToEnd(response.headers, STRIPPED_RESPONSE);
    if (maskPii)
      for (const name of ['etag', 'content-md5', 'digest', 'content-digest', 'last-modified'])
        delete upstreamHeaders[name];
    const headers: Record<string, string | string[]> = { ...upstreamHeaders, ...rateHeaders };

    // 9. Inspect (mask / cache) or stream straight through ----------------------
    const hasBody = ![204, 205, 304].includes(response.status) && input.method !== 'HEAD';
    const contentType = String(response.headers['content-type'] ?? '');
    const declaredLength = Number(response.headers['content-length'] ?? 0);
    // A body without a type is read when masking is on: it is fine only if empty.
    const inspectable =
      (/json|text|xml/i.test(contentType) || (maskPii && !contentType)) &&
      !response.headers['content-encoding'] &&
      declaredLength <= MAX_BUFFERED_BYTES;

    if (maskPii && !inspectable && hasBody) {
      response.body.destroy();
      throw new AppException(
        HttpStatus.BAD_GATEWAY,
        'PII_INSPECTION_REQUIRED',
        t('proxy.mask_required'),
      );
    }
    if (!mustInspect || !inspectable) {
      return { status: response.status, headers, body: response.body, cache: 'BYPASS' };
    }

    let read: Buffer | Readable;
    try {
      read = await readUpTo(response.body, MAX_BUFFERED_BYTES);
    } catch (error) {
      // Nothing was sent to the client yet, so a body cut halfway is a clean 502.
      throw this.toGatewayError(error);
    }
    if (!Buffer.isBuffer(read)) {
      // Too large to keep. Only masking has to see all of it; the cache can do without.
      if (!maskPii) return { status: response.status, headers, body: read, cache: 'BYPASS' };
      read.destroy();
      throw new AppException(
        HttpStatus.BAD_GATEWAY,
        'UPSTREAM_RESPONSE_TOO_LARGE',
        t('proxy.response_too_large'),
      );
    }
    let body = read;
    if (maskPii && hasBody) {
      try {
        body = maskResponse(body, contentType);
      } catch {
        throw new AppException(
          HttpStatus.BAD_GATEWAY,
          'PII_INSPECTION_REQUIRED',
          t('proxy.mask_required'),
        );
      }
    }
    delete headers['content-length'];

    const vary = String(response.headers.vary ?? '')
      .toLowerCase()
      .split(',')
      .map((h) => h.trim());
    // Delegate all explicit freshness directives to the upstream instead of overriding them.
    const store =
      cacheKey &&
      response.status === 200 &&
      !response.headers['set-cookie'] &&
      !response.headers['cache-control'] &&
      !response.headers.expires &&
      vary.every((h) => ['', 'accept', 'accept-language', 'accept-encoding'].includes(h));
    if (store && cacheKey) {
      const entry: CachedResponse = {
        status: response.status,
        headers: Object.fromEntries(
          Object.entries(upstreamHeaders).filter(([name]) => name !== 'content-length'),
        ),
        body: body.toString('base64'),
      };
      await this.cache.setJson(cacheKey, entry, route.api.cacheTtlSeconds).catch(() => undefined);
    }
    return { status: response.status, headers, body, cache: store ? 'MISS' : 'BYPASS' };
  }

  private requestHeaders(input: ProxyInput, orgSlug: string, identityEncoding: boolean): HeaderMap {
    const headers = endToEnd(input.headers, STRIPPED_REQUEST);
    headers['x-forwarded-for'] = input.clientIp;
    headers['x-forwarded-proto'] = input.protocol;
    headers['x-request-id'] = input.requestId;
    headers['x-gateway-organization'] = orgSlug;
    // We must read the body to mask or cache it, so ask for it uncompressed.
    if (identityEncoding) headers['accept-encoding'] = 'identity';
    return headers;
  }

  private toGatewayError(error: unknown): AppException {
    const kind = error instanceof UpstreamError ? error.kind : undefined;
    // The second one comes from the response stream itself: the body stalled.
    if (kind === 'timeout' || (error as { code?: string })?.code === 'UND_ERR_BODY_TIMEOUT') {
      return new AppException(HttpStatus.GATEWAY_TIMEOUT, 'UPSTREAM_TIMEOUT', t('proxy.timeout'));
    }
    if (kind === 'blocked') {
      return new AppException(
        HttpStatus.BAD_GATEWAY,
        'UPSTREAM_BLOCKED',
        t('proxy.unsafe_upstream'),
      );
    }
    return new AppException(HttpStatus.BAD_GATEWAY, 'UPSTREAM_UNAVAILABLE', t('proxy.unreachable'));
  }
}

/**
 * One client must not be able to open the circuit for everybody, so a call that
 * failed because its body never arrived is not held against the upstream. A client
 * that leaves after sending everything proves nothing: a hanging upstream still counts.
 */
function causedByClient(error: unknown, upload?: ClientUpload): boolean {
  if (upload === 'aborted') return true;
  return upload === 'waiting' && error instanceof UpstreamError && error.kind === 'timeout';
}

function safePath(rawPath: string): string | undefined {
  try {
    return normalizeProxyPath(rawPath);
  } catch {
    return undefined;
  }
}

function bodyTooLarge(): AppException {
  return new AppException(
    HttpStatus.PAYLOAD_TOO_LARGE,
    'PAYLOAD_TOO_LARGE',
    t('proxy.body_too_large'),
    // The rest of the body is still coming: nobody will read it on this connection.
    { Connection: 'close' },
  );
}

/** Everything but the headers of one connection, including those `Connection` names. */
function endToEnd(source: IncomingHttpHeaders | HeaderMap, stripped: Set<string>): HeaderMap {
  const named = String(source.connection ?? '')
    .toLowerCase()
    .split(',')
    .map((name) => name.trim());
  const headers: HeaderMap = {};
  for (const [name, value] of Object.entries(source)) {
    const lower = name.toLowerCase();
    if (value === undefined || HOP_BY_HOP.has(lower) || stripped.has(lower)) continue;
    if (named.includes(lower)) continue;
    headers[lower] = value;
  }
  return headers;
}

/** Passes a body of unknown length on, and breaks it off once it grows past `limit`. */
function limitBody(source: Readable, limit: number) {
  let size = 0;
  const body = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      if (size > limit) done(new Error('Request body too large'));
      else done(null, chunk);
    },
  });
  // pipe() reports neither of these. Whoever sends `body` has to hear of them.
  source.once('error', (error) => body.destroy(error));
  source.once('close', () => {
    if (!source.readableEnded) body.destroy(new Error('Client left'));
  });
  // Whatever the upstream did not wait for is read and thrown away, or the client's
  // connection would stay blocked on it.
  body.once('close', () => source.resume());
  body.on('error', () => undefined);
  source.pipe(body);
  return {
    body,
    exceeded: () => size > limit,
    holdsData: () => body.readableLength + body.writableLength > 0,
  };
}

/** The whole body, or a stream that still yields all of it when it is over `limit`. */
async function readUpTo(stream: Readable, limit: number): Promise<Buffer | Readable> {
  const chunks: Buffer[] = [];
  let size = 0;
  const rest = stream[Symbol.asyncIterator]() as AsyncIterableIterator<Buffer | string>;
  for (let next = await rest.next(); !next.done; next = await rest.next()) {
    const buffer = Buffer.isBuffer(next.value) ? next.value : Buffer.from(next.value);
    size += buffer.length;
    chunks.push(buffer);
    if (size > limit) {
      const whole = Readable.from(
        (async function* () {
          yield* chunks;
          yield* rest;
        })(),
      );
      // Closed before the first read, the generator above would leave the upstream open.
      whole.once('close', () => stream.destroy());
      return whole;
    }
  }
  return Buffer.concat(chunks);
}
