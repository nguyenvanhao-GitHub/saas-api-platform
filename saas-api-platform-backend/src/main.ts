import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ProblemDetailsFilter } from './shared/http/problem-details.filter';
import { AppWinstonLogger } from './shared/logger/winston.logger';

/** Shared by main() and the e2e tests so both run the exact same pipeline. */
export function configureApp(app: NestExpressApplication): INestApplication {
  const config = app.get(ConfigService);

  // Number of reverse proxies (nginx/Caddy) in front of the API. Makes req.ip
  // the real client address instead of trusting a spoofable header.
  app.set('trust proxy', Number(config.get('TRUST_PROXY_HOPS', 1)));
  app.use(helmet());
  app.enableCors({
    origin: config.get<string>('CORS_ORIGIN', 'http://localhost:4200').split(','),
    credentials: true,
    exposedHeaders: [
      'X-Correlation-Id',
      'X-Request-Id',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'Retry-After',
    ],
  });
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();
  return app;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new AppWinstonLogger(),
    rawBody: true, // needed to verify HMAC signatures on payment webhooks
  });
  configureApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('SaaS API Platform')
    .setDescription('Multi-tenant API gateway, usage-based billing and SLA support desk')
    .setVersion('2.0.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'X-API-KEY', in: 'header' }, 'X-API-KEY')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(app.get(ConfigService).get('PORT', 3000));
  await app.listen(port);
  new Logger('Bootstrap').log(`API listening on :${port} (Swagger: /docs)`);
}

if (require.main === module) {
  void bootstrap();
}
