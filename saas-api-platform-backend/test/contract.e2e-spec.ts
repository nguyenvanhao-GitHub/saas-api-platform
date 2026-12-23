import { NestExpressApplication } from '@nestjs/platform-express';
import { OpenAPIObject } from '@nestjs/swagger';
import Ajv, { ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';
import * as request from 'supertest';
import { buildOpenApiDocument } from '../src/shared/http/openapi';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { createAdminAndLogin, createTestApp, resetDatabase, subscribedLastMonth } from './helpers';

type Method = 'get' | 'post' | 'patch';

/**
 * The console and the portal compile against types generated from the
 * OpenAPI document. This suite checks that real responses match that
 * document, so a generated type cannot promise a field the API does not send.
 */
describe('OpenAPI contract (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  let document: OpenAPIObject;
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    http = request(app.getHttpServer());
    document = buildOpenApiDocument(app);
    // Components are registered once under an id so `$ref`s resolve.
    ajv.addSchema(rewriteRefs({ components: document.components }), 'openapi');
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  function validatorFor(method: Method, path: string, status: number): ValidateFunction {
    const operation = document.paths[path]?.[method];
    const response = operation?.responses?.[String(status)] as
      { content?: Record<string, { schema?: object }> } | undefined;
    const schema = response?.content?.['application/json']?.schema;
    if (!schema) {
      throw new Error(`${method.toUpperCase()} ${path} documents no JSON schema for ${status}`);
    }
    return ajv.compile(rewriteRefs(schema));
  }

  /** Calls the route and checks status and body against the document. */
  async function call(
    method: Method,
    path: string,
    url: string,
    token: string,
    body?: object,
  ): Promise<request.Response> {
    const req = http[method](url).set('Authorization', `Bearer ${token}`);
    const res = await (body ? req.send(body) : req);
    const validate = validatorFor(method, path, res.status);
    if (!validate(res.body)) {
      throw new Error(
        `${method.toUpperCase()} ${url} (${res.status}) does not match the contract:\n` +
          ajv.errorsText(validate.errors, { separator: '\n' }),
      );
    }
    return res;
  }

  it('sends the session, billing, API key and webhook shapes the contract documents', async () => {
    const reg = await http
      .post('/api/v1/auth/register')
      .send({ email: 'contract@acme.test', password: 'Secret123', fullName: 'Contract' })
      .expect(201);
    expect(validatorFor('post', '/api/v1/auth/register', 201)(reg.body)).toBe(true);
    const token = reg.body.data.accessToken as string;

    const admin = await createAdminAndLogin(app, prisma);
    const product = await http
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({ name: 'Pro', basePrice: 10, planType: 'FIXED', rateLimitPerMinute: 60 })
      .expect(201);
    const productId = product.body.data.id as string;

    for (const path of [
      '/api/v1/organizations',
      '/api/v1/payments/options',
      '/api/v1/invoices/usage/daily',
    ])
      await call('get', path, path, token);
    await call('get', '/api/v1/products', '/api/v1/products', token);
    await call(
      'post',
      '/api/v1/subscriptions/{productId}',
      `/api/v1/subscriptions/${productId}`,
      token,
    );
    await call('get', '/api/v1/subscriptions/me', '/api/v1/subscriptions/me', token);
    await subscribedLastMonth(prisma);
    const invoice = await call(
      'post',
      '/api/v1/invoices/generate',
      '/api/v1/invoices/generate',
      token,
    );
    await call('get', '/api/v1/invoices/me', '/api/v1/invoices/me', token);
    await call('get', '/api/v1/invoices/estimate', '/api/v1/invoices/estimate', token);
    await call('post', '/api/v1/coupons', '/api/v1/coupons', admin, {
      code: 'CONTRACT',
      discountType: 'PERCENTAGE',
      discountValue: 10,
    });
    await call('get', '/api/v1/coupons', '/api/v1/coupons', admin);
    await call('post', '/api/v1/coupons/validate', '/api/v1/coupons/validate', token, {
      code: 'CONTRACT',
      originalPrice: 10,
    });
    const preview = await call(
      'get',
      '/api/v1/payments/vietqr/{invoiceId}',
      `/api/v1/payments/vietqr/${invoice.body.data.id}`,
      token,
    );

    expect(preview.body.data.sandbox).toBe(true);
    expect(preview.body.data).not.toHaveProperty('accountNumber');
    expect(preview.body.data).not.toHaveProperty('qrImageUrl');
    await call(
      'post',
      '/api/v1/payments/sandbox/vietqr/{invoiceId}/simulate',
      '/api/v1/payments/sandbox/vietqr/' + invoice.body.data.id + '/simulate',
      token,
    );
    await prisma.paymentTransaction.create({
      data: { transactionReference: 'FT-UNKNOWN', amount: 1, status: 'REVIEW_REQUIRED' },
    });
    await call('get', '/api/v1/payments/admin', '/api/v1/payments/admin?view=ALL', admin);
    const key = await call('post', '/api/v1/api-keys', '/api/v1/api-keys', token, {
      keyName: 'contract',
    });
    await call('get', '/api/v1/api-keys', '/api/v1/api-keys', token);
    await call(
      'patch',
      '/api/v1/api-keys/{id}/toggle',
      `/api/v1/api-keys/${key.body.data.id}/toggle`,
      token,
    );

    const hook = await call('post', '/api/v1/webhooks', '/api/v1/webhooks', token, {
      targetUrl: 'http://127.0.0.1:9/hook',
      events: 'invoice.paid',
    });
    await call('get', '/api/v1/webhooks/me', '/api/v1/webhooks/me', token);
    await call(
      'post',
      '/api/v1/webhooks/{id}/rotate-secret',
      `/api/v1/webhooks/${hook.body.data.id}/rotate-secret`,
      token,
    );
    await call('get', '/api/v1/public/status', '/api/v1/public/status', token);
  });
});

/**
 * Points `#/components/...` references at the schema registered as "openapi", and writes
 * OpenAPI's `nullable` reference in a way a JSON Schema validator understands.
 */
function rewriteRefs<T>(schema: T): T {
  return JSON.parse(
    JSON.stringify(schema).replace(/"#\/components\//g, '"openapi#/components/'),
    (_key, value) => {
      if (!value?.nullable || !value.allOf) return value;
      const { nullable: _nullable, allOf, ...rest } = value;
      return { ...rest, anyOf: [{ allOf }, { type: 'null' }] };
    },
  ) as T;
}
