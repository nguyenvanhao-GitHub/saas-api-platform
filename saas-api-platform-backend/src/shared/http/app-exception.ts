import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Exception carrying a stable, machine-readable business error code
 * (e.g. `TICKET_INVALID_TRANSITION`) next to the human-readable message.
 * Clients branch on `code`, never on the message text. Optional headers
 * (e.g. `Retry-After`) are copied onto the error response.
 */
export class AppException extends HttpException {
  constructor(
    status: HttpStatus,
    code: string,
    message: string,
    public readonly headers: Record<string, string> = {},
  ) {
    super({ code, message }, status);
  }
}
