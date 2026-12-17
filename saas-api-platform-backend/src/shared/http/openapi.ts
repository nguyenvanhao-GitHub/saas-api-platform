import { applyDecorators, INestApplication, Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOkResponse,
  ApiProperty,
  DocumentBuilder,
  getSchemaPath,
  OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';

/** The `{ code, message, timestamp, data }` envelope every JSON endpoint returns. */
export class ApiEnvelopeDto {
  @ApiProperty({ example: 1000 })
  code!: number;

  @ApiProperty({ example: 'Success' })
  message!: string;

  @ApiProperty({ format: 'date-time' })
  timestamp!: string;
}

/**
 * Documents a 200 response as the envelope with `data` of the given model,
 * so generated clients (the Next.js portal) get the real response type.
 */
export function ApiOkEnvelope<T extends Type<unknown>>(
  model: T,
  options: { isArray?: boolean } = {},
) {
  const data = options.isArray
    ? { type: 'array', items: { $ref: getSchemaPath(model) } }
    : { $ref: getSchemaPath(model) };
  return applyDecorators(
    ApiExtraModels(ApiEnvelopeDto, model),
    ApiOkResponse({
      schema: {
        allOf: [
          { $ref: getSchemaPath(ApiEnvelopeDto) },
          { type: 'object', required: ['data'], properties: { data } },
        ],
      },
    }),
  );
}

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('SaaS API Platform')
    .setDescription(
      'Control plane of a multi-tenant API gateway. Proxied traffic goes to ' +
        '`/gw/{organizationSlug}/{apiSlug}/{path}` with an `X-API-KEY` header.',
    )
    .setVersion('2.0.0')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, config);
}
