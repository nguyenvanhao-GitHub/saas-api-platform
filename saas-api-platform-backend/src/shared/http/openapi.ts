import { applyDecorators, INestApplication, Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiResponse,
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
 * Documents a success response as the envelope with `data` of the given
 * model, so generated clients (portal and console) get the real response
 * type. `status` is 201 for POST routes that create something.
 */
export function ApiOkEnvelope<T extends Type<unknown>>(
  model: T,
  options: { isArray?: boolean; status?: 200 | 201 } = {},
) {
  const data = options.isArray
    ? { type: 'array', items: { $ref: getSchemaPath(model) } }
    : { $ref: getSchemaPath(model) };
  return applyDecorators(
    ApiExtraModels(ApiEnvelopeDto, model),
    ApiResponse({
      status: options.status ?? 200,
      description: options.status === 201 ? 'Created' : 'OK',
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
