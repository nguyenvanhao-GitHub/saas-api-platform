import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { STATUS_CODES } from 'http';
import { AppException } from './app-exception';
import { t } from '../i18n/translate';

/**
 * RFC 7807 "problem details" body. `message` is kept as an extension member so
 * clients written against the previous error shape keep working.
 */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  correlationId?: string;
  errors?: string[];
  timestamp: string;
  message: string;
}

const DEFAULT_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'RATE_LIMITED',
  502: 'BAD_GATEWAY',
  503: 'SERVICE_UNAVAILABLE',
  504: 'GATEWAY_TIMEOUT',
};

interface MappedError {
  status: number;
  detail: string;
  code?: string;
  errors?: string[];
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { correlationId?: string }>();

    const mapped = this.map(exception);
    if (mapped.status >= 500) {
      this.logger.error(
        `${req.method} ${req.originalUrl} -> ${mapped.status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const code = mapped.code ?? DEFAULT_CODES[mapped.status] ?? 'INTERNAL_ERROR';
    const body: ProblemDetails = {
      type: 'about:blank',
      title: STATUS_CODES[mapped.status] ?? 'Error',
      status: mapped.status,
      detail: mapped.detail,
      instance: req.originalUrl,
      code,
      correlationId: req.correlationId,
      ...(mapped.errors ? { errors: mapped.errors } : {}),
      timestamp: new Date().toISOString(),
      message: mapped.detail,
    };

    if (res.headersSent) {
      // A streamed proxy response already started; all we can do is cut it.
      res.end();
      return;
    }
    if (exception instanceof AppException) res.set(exception.headers);
    res.status(mapped.status).type('application/problem+json').json(body);
  }

  private map(exception: unknown): MappedError {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'string') return { status, detail: response };
      const body = response as { message?: string | string[]; code?: string };
      if (Array.isArray(body.message)) {
        return {
          status,
          detail: t('error.validation'),
          code: 'VALIDATION_FAILED',
          errors: body.message,
        };
      }
      return { status, detail: body.message ?? exception.message, code: body.code };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return { status: HttpStatus.CONFLICT, detail: t('error.duplicate'), code: 'DUPLICATE' };
      }
      if (exception.code === 'P2025') {
        return { status: HttpStatus.NOT_FOUND, detail: t('error.not_found') };
      }
    }

    // Never leak internal error messages to clients; the stack is logged above.
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail: t('error.internal'),
    };
  }
}
