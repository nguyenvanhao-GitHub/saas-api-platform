import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { resolveLocale } from '../i18n/locales';
import { RequestContext } from './request-context';

const CORRELATION_ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request & { correlationId?: string }, res: Response, next: NextFunction) {
    const incoming = req.header('x-correlation-id');
    const correlationId =
      incoming && CORRELATION_ID_PATTERN.test(incoming) ? incoming : randomUUID();
    const locale = resolveLocale(req.header('accept-language'));
    // req.ip honours the `trust proxy` setting in main.ts. Reading the raw
    // X-Forwarded-For header here would let any client spoof its IP and walk
    // straight past the CIDR firewall.
    const clientIp = req.ip ?? '127.0.0.1';

    req.correlationId = correlationId;
    res.setHeader('X-Correlation-Id', correlationId);
    // API messages depend on the language, so shared caches must key on it.
    // Proxied responses (/gw) belong to the upstream and are left alone.
    if (!/^\/gw\//i.test(req.originalUrl)) {
      res.vary('Accept-Language');
      res.setHeader('Content-Language', locale);
    }
    const userAgent = req.header('user-agent')?.slice(0, 255);
    RequestContext.run({ correlationId, clientIp, userAgent, locale }, () => next());
  }
}
