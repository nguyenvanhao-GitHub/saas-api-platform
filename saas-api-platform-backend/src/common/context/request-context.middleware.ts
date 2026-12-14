import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { RequestContext } from './request-context';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(
    req: Request & { correlationId?: string },
    res: Response,
    next: NextFunction,
  ) {
    const correlationId =
      req.header('X-Correlation-Id') ||
      req.header('x-correlation-id') ||
      uuidv4();
    const acceptLang = (req.header('accept-language') || 'vi').toLowerCase();
    const locale: 'vi' | 'en' = acceptLang.startsWith('en') ? 'en' : 'vi';
    const clientIp =
      (req.header('x-forwarded-for') || '').split(',')[0].trim() ||
      req.ip ||
      '127.0.0.1';

    req.correlationId = correlationId;
    res.setHeader('X-Correlation-Id', correlationId);

    RequestContext.run({ correlationId, clientIp, locale }, () => next());
  }
}
