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
import { resolveLocale } from '../i18n/locales';
import { MessageKey, t } from '../i18n/translate';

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
  413: 'PAYLOAD_TOO_LARGE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'RATE_LIMITED',
  502: 'BAD_GATEWAY',
  503: 'SERVICE_UNAVAILABLE',
  504: 'GATEWAY_TIMEOUT',
};

/**
 * Texts of Nest and its libraries, always in English and written for developers. The
 * reader gets ours for the status instead, in their language.
 */
const LIBRARY_TEXT = /^(ThrottlerException|Validation failed \(|Cannot [A-Z]+ \/)/;
const GENERIC: Record<number, MessageKey> = {
  400: 'error.bad_request',
  401: 'auth.token_invalid',
  403: 'auth.forbidden_action',
  404: 'error.not_found',
  409: 'error.conflict',
  429: 'error.too_many_requests',
  503: 'error.unavailable',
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

    const mapped = this.map(exception, req);
    if (mapped.status >= 500) {
      // Without the query string: callers may put tokens or personal data there.
      const [path] = req.originalUrl.split('?');
      this.logger.error(
        `${req.method} ${path} -> ${mapped.status}`,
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

  private map(exception: unknown, req: Request): MappedError {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const body = (typeof response === 'string' ? { message: response } : response) as {
        message?: string | string[];
        code?: string;
      };
      if (Array.isArray(body.message)) {
        return {
          status,
          detail: t('error.validation'),
          code: 'VALIDATION_FAILED',
          errors: body.message,
        };
      }
      const message = body.message ?? exception.message;
      const library = LIBRARY_TEXT.test(message) || message === STATUS_CODES[status];
      const generic = message.startsWith('Cannot ') ? 'error.no_route' : GENERIC[status];
      return { status, detail: library && generic ? t(generic) : message, code: body.code };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return { status: HttpStatus.CONFLICT, detail: t('error.duplicate'), code: 'DUPLICATE' };
      }
      if (exception.code === 'P2025') {
        return { status: HttpStatus.NOT_FOUND, detail: t('error.not_found') };
      }
      if (exception.code === 'P2000') {
        return { status: HttpStatus.BAD_REQUEST, detail: t('error.value_too_long') };
      }
      if (exception.code === 'P2020') {
        return { status: HttpStatus.BAD_REQUEST, detail: t('error.value_out_of_range') };
      }
      // Two serializable transactions met. Nothing was written, so trying again is safe.
      if (exception.code === 'P2034') {
        return { status: HttpStatus.CONFLICT, detail: t('error.conflict'), code: 'CONFLICT' };
      }
    }

    // The body parser runs before Nest, so it throws plain errors with a 4xx status
    // and the language of the request is not known to t() yet.
    const status = (exception as { status?: unknown } | null)?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      const locale = resolveLocale(req.headers?.['accept-language']);
      const tooLarge = status === HttpStatus.PAYLOAD_TOO_LARGE;
      return {
        status,
        detail: t(tooLarge ? 'error.body_too_large' : 'error.unreadable_body', undefined, locale),
      };
    }

    // Never leak internal error messages to clients; the stack is logged above.
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail: t('error.internal'),
    };
  }
}
