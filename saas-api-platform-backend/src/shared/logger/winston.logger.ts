import { LoggerService } from '@nestjs/common';
import * as winston from 'winston';
import { RequestContext } from '../http/request-context';

/** Adds the id a customer quotes from an error, so that its log lines can be found. */
const correlation = winston.format((info) => {
  const correlationId = RequestContext.getCorrelationId();
  return correlationId ? { ...info, correlationId } : info;
});

export class AppWinstonLogger implements LoggerService {
  private readonly logger: winston.Logger;

  constructor(transport: winston.transport = new winston.transports.Console()) {
    this.logger = winston.createLogger({
      level: process.env.LOG_LEVEL || 'info',
      format: winston.format.combine(
        correlation(),
        winston.format.timestamp(),
        winston.format.json(),
      ),
      defaultMeta: { service: 'saas-api-platform-backend' },
      transports: [transport],
    });
  }

  log(message: string, context?: string) {
    this.logger.info(message, { context });
  }

  /** Nest puts the class name last; a stack comes before it, when there is one. */
  error(message: string, ...rest: string[]) {
    const context = rest.pop();
    this.logger.error(message, { trace: rest[0], context });
  }

  warn(message: string, context?: string) {
    this.logger.warn(message, { context });
  }

  debug(message: string, context?: string) {
    this.logger.debug(message, { context });
  }
}
