import { INestApplication, Logger, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import * as cookieParser from 'cookie-parser';
import { json, Request, urlencoded } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { buildOpenApiDocument } from './shared/http/openapi';
import { ProblemDetailsFilter } from './shared/http/problem-details.filter';
import { AppValidationPipe } from './shared/http/validation';
import { AppWinstonLogger } from './shared/logger/winston.logger';

/** Everything except the gateway data plane gets parsed bodies. */
const NOT_GATEWAY = /^(?!\/gw\/).*/i;

/**
 * Shared by main() and the e2e tests so both run the exact same pipeline.
 * The app must be created with `bodyParser: false`: body parsing is set up
 * here so that /gw/* requests keep their raw stream for proxying.
 */
export function configureApp(app: NestExpressApplication): INestApplication {
  const config = app.get(ConfigService);

  // Number of reverse proxies (nginx/Caddy) in front of the API. Makes req.ip
  // the real client address instead of trusting a spoofable header.
  app.set('trust proxy', Number(config.get('TRUST_PROXY_HOPS', 1)));
  app.use(helmet());
  app.use(cookieParser());
  app.use(
    NOT_GATEWAY,
    json({
      limit: '1mb',
      // Keep the exact bytes: webhook signatures are computed over them.
      verify: (req: Request & { rawBody?: Buffer }, _res, buffer) => {
        req.rawBody = buffer;
      },
    }),
    urlencoded({ extended: false, limit: '1mb' }),
  );
  app.enableCors({
    origin: config.get<string>('CORS_ORIGIN', 'http://localhost:4200').split(','),
    credentials: true,
    exposedHeaders: [
      'X-Correlation-Id',
      'X-Request-Id',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'Retry-After',
      'X-Cache',
      'X-Gateway-Latency-Ms',
    ],
  });
  app.setGlobalPrefix('api/v1', { exclude: [{ path: 'gw/(.*)', method: RequestMethod.ALL }] });
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.useGlobalPipes(new AppValidationPipe());
  app.enableShutdownHooks();
  return app;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new AppWinstonLogger(),
    bodyParser: false,
  });
  configureApp(app);

  SwaggerModule.setup('docs', app, buildOpenApiDocument(app));

  const port = Number(app.get(ConfigService).get('PORT', 3000));
  await app.listen(port);
  // The proxy in front keeps idle connections for two minutes. If this side closed them
  // first, a request sent at that moment would be lost.
  const server = app.getHttpServer();
  server.keepAliveTimeout = 125_000;
  server.headersTimeout = 130_000;
  new Logger('Bootstrap').log(`API listening on :${port} (Swagger: /docs, gateway: /gw)`);
}

if (require.main === module) {
  void bootstrap();
}
