import { All, Controller, Param, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import { pipeline } from 'stream/promises';
import { Public } from '../../../../shared/auth/decorators';
import { ProxyService, ProxyTrace } from '../../application/proxy.service';
import { UsageRecorder } from '../../application/usage-recorder.service';

/**
 * Data plane: `ANY /gw/{orgSlug}/{apiSlug}/{path...}`.
 *
 * Not under /api/v1 and not documented in Swagger: this is the customer's API,
 * proxied, not part of the platform's own API. Authentication is the API key
 * (not a JWT) and rate limiting is the per-key token bucket (not the IP
 * throttler used for the console).
 */
@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller('gw')
export class GatewayProxyController {
  constructor(
    private readonly proxy: ProxyService,
    private readonly recorder: UsageRecorder,
  ) {}

  @All([':orgSlug/:apiSlug', ':orgSlug/:apiSlug/*'])
  async forward(
    @Param('orgSlug') orgSlug: string,
    @Param('apiSlug') apiSlug: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const trace: ProxyTrace = { startedAt: Date.now() };
    const requestId = `req_${randomUUID().replace(/-/g, '')}`;
    const clientIp = req.ip ?? '0.0.0.0';
    res.setHeader('X-Request-Id', requestId);
    res.on('finish', () =>
      this.recorder.record({
        trace,
        requestId,
        apiSlug,
        method: req.method,
        status: res.statusCode,
        clientIp,
        finishedAt: Date.now(),
      }),
    );

    // Use the raw, still-encoded URL: Express has already decoded req.params,
    // and decoding twice would turn %252e%252e into "..".
    const [pathname, search = ''] = req.originalUrl.split('?', 2);
    const prefix = `/gw/${encodeURIComponent(orgSlug)}/${encodeURIComponent(apiSlug)}`;
    const rawPath = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : '/';

    const result = await this.proxy.handle(
      {
        orgSlug,
        apiSlug,
        rawPath,
        search,
        method: req.method,
        headers: req.headers,
        body: req,
        clientIp,
        requestId,
        protocol: req.protocol,
      },
      trace,
    );

    res.status(result.status);
    res.set(result.headers);
    res.setHeader('X-Cache', result.cache);
    res.setHeader('X-Gateway-Latency-Ms', String(Date.now() - trace.startedAt));
    if (Buffer.isBuffer(result.body)) {
      res.end(result.body);
      return;
    }
    // Stream the upstream body straight to the client: constant memory use
    // whatever the payload size, and backpressure is handled by pipeline().
    await pipeline(result.body, res).catch(() => res.destroy());
  }
}
