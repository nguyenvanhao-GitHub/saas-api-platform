import {
  ArgumentsHost,
  BadRequestException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { AppException } from './app-exception';
import { ProblemDetails, ProblemDetailsFilter } from './problem-details.filter';

function respond(exception: unknown, headersSent = false, language = 'vi') {
  const res = {
    headersSent,
    statusCode: 0,
    body: undefined as ProblemDetails | undefined,
    headers: {} as Record<string, string>,
    contentType: '',
    ended: false,
    set(headers: Record<string, string>) {
      Object.assign(this.headers, headers);
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    type(value: string) {
      this.contentType = value;
      return this;
    },
    json(body: ProblemDetails) {
      this.body = body;
      return this;
    },
    end() {
      this.ended = true;
    },
  };
  const req = {
    method: 'GET',
    originalUrl: '/api/v1/things/1',
    correlationId: 'corr-1',
    headers: { 'accept-language': language },
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }),
  } as unknown as ArgumentsHost;
  new ProblemDetailsFilter().catch(exception, host);
  return res;
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError('db error', { code, clientVersion: 'test' });
}

describe('ProblemDetailsFilter', () => {
  it('writes an RFC 7807 body with the business code and correlation id', () => {
    const res = respond(new AppException(HttpStatus.CONFLICT, 'ORG_SLUG_TAKEN', 'Slug đã tồn tại'));
    expect(res.statusCode).toBe(409);
    expect(res.contentType).toBe('application/problem+json');
    expect(res.body).toMatchObject({
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      detail: 'Slug đã tồn tại',
      message: 'Slug đã tồn tại',
      code: 'ORG_SLUG_TAKEN',
      instance: '/api/v1/things/1',
      correlationId: 'corr-1',
    });
  });

  it('copies headers such as Retry-After from the exception', () => {
    const res = respond(
      new AppException(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'slow down', {
        'Retry-After': '7',
      }),
    );
    expect(res.headers['Retry-After']).toBe('7');
  });

  it('turns validation errors into VALIDATION_FAILED with the list of problems', () => {
    const res = respond(new BadRequestException(['email must be an email', 'name is empty']));
    expect(res.body).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      errors: ['email must be an email', 'name is empty'],
    });
  });

  it('falls back to a default code per status', () => {
    expect(respond(new NotFoundException('missing')).body).toMatchObject({
      code: 'NOT_FOUND',
      detail: 'missing',
    });
  });

  it('maps unique-constraint and not-found database errors', () => {
    expect(respond(prismaError('P2002')).body).toMatchObject({ status: 409, code: 'DUPLICATE' });
    expect(respond(prismaError('P2025')).body).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('blames the client, in its language, for a body the parser refused', () => {
    const parserError = (status: number, message: string) =>
      Object.assign(new Error(message), { status, expose: true });
    expect(respond(parserError(413, 'request entity too large'), false, 'en').body).toMatchObject({
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      detail: 'The request body is too large (1 MB at most)',
    });
    expect(respond(parserError(400, 'request aborted')).body).toMatchObject({
      status: 400,
      code: 'BAD_REQUEST',
      detail: 'Không đọc được nội dung gửi lên',
    });
    // An upstream or library error that happens to carry a 5xx status stays hidden.
    expect(respond(parserError(502, 'secret')).body).toMatchObject({ status: 500 });
  });

  it('answers 400, not 500, when a value does not fit its column', () => {
    expect(respond(prismaError('P2000')).body).toMatchObject({ status: 400, code: 'BAD_REQUEST' });
    expect(respond(prismaError('P2020')).body).toMatchObject({ status: 400, code: 'BAD_REQUEST' });
  });

  it('asks to try again when two transactions met', () => {
    expect(respond(prismaError('P2034')).body).toMatchObject({ status: 409, code: 'CONFLICT' });
  });

  it.each([
    [new ThrottlerException(), 429, 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút'],
    [new ServiceUnavailableException(), 503, /^Dịch vụ tạm thời không khả dụng/],
    [new BadRequestException(), 400, 'Yêu cầu không hợp lệ'],
    [new BadRequestException('Validation failed (uuid is expected)'), 400, 'Yêu cầu không hợp lệ'],
    [new NotFoundException('Cannot GET /api/v1/nope'), 404, 'Không có địa chỉ này'],
  ])('replaces the English text of a library (%s)', (exception, status, detail) => {
    const { body } = respond(exception);
    expect(body?.status).toBe(status);
    expect(body?.detail).toMatch(detail);
  });

  it('never leaks the message of an unexpected error', () => {
    const res = respond(new Error('password=hunter2 at db.internal:5432'));
    expect(res.statusCode).toBe(500);
    expect(res.body?.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });

  it('only ends the connection when a streamed response already started', () => {
    const res = respond(new Error('upstream broke mid-stream'), true);
    expect(res.ended).toBe(true);
    expect(res.body).toBeUndefined();
  });
});
