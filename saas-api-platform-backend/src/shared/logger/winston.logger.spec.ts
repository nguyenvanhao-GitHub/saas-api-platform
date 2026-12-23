import { Writable } from 'stream';
import * as winston from 'winston';
import { RequestContext } from '../http/request-context';
import { AppWinstonLogger } from './winston.logger';

describe('AppWinstonLogger', () => {
  function setup() {
    const lines: Record<string, unknown>[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _encoding, done) {
        lines.push(JSON.parse(chunk.toString()));
        done();
      },
    });
    return { lines, logger: new AppWinstonLogger(new winston.transports.Stream({ stream })) };
  }

  it('writes the correlation id of the request it runs in', () => {
    const { lines, logger } = setup();
    RequestContext.run({ correlationId: 'corr-1', clientIp: '::1', locale: 'en' }, () =>
      logger.error('GET /x -> 500', 'Error: boom', 'HTTP'),
    );
    logger.warn('later', 'Cron');
    expect(lines[0]).toMatchObject({
      message: 'GET /x -> 500',
      trace: 'Error: boom',
      context: 'HTTP',
      correlationId: 'corr-1',
    });
    expect(lines[1]).not.toHaveProperty('correlationId');
  });

  it('does not take the class name for a stack', () => {
    const { lines, logger } = setup();
    logger.error('failed', 'Mailer');
    expect(lines[0]).toMatchObject({ context: 'Mailer' });
    expect(lines[0]).not.toHaveProperty('trace');
  });
});
