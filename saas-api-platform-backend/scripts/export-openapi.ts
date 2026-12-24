/**
 * Writes the OpenAPI document to contracts/openapi.json, the contract the
 * Next.js portal generates its API types from. CI regenerates it and fails
 * when the committed file is stale.
 *
 * Runs Nest in preview mode: modules and controllers are resolved for their
 * metadata, but no provider is instantiated, so no database is needed.
 */
import { writeFileSync, mkdirSync } from 'fs';
import { dirname, resolve } from 'path';

// ConfigModule validates the environment when AppModule is imported.
process.env.DATABASE_URL ??= 'postgresql://openapi:openapi@localhost:5432/openapi';
process.env.JWT_SECRET ??= 'openapi-export-only-not-a-real-secret-0000';

async function main(): Promise<void> {
  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../src/app.module');
  const { buildOpenApiDocument } = await import('../src/shared/http/openapi');

  const app = await NestFactory.create(AppModule, {
    preview: true,
    logger: false,
    bodyParser: false,
  });
  // Same prefix as configureApp(); the gateway data plane is excluded from the docs anyway.
  app.setGlobalPrefix('api/v1');
  const document = buildOpenApiDocument(app);

  const target = resolve(__dirname, '../../contracts/openapi.json');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`);
  await app.close();
  process.stdout.write(`OpenAPI document written to ${target}\n`);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
