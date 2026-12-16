import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Exception carrying a stable, machine-readable business error code
 * (e.g. `TICKET_INVALID_TRANSITION`) next to the human-readable message.
 * Clients branch on `code`, never on the message text.
 */
export class AppException extends HttpException {
  constructor(status: HttpStatus, code: string, message: string) {
    super({ code, message }, status);
  }
}
