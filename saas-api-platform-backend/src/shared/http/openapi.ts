import { applyDecorators, INestApplication, Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProduces,
  ApiProperty,
  ApiResponse,
  DocumentBuilder,
  getSchemaPath,
  OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '../i18n/locales';

/** The `{ code, message, timestamp, data }` envelope every JSON endpoint returns. */
export class ApiEnvelopeDto {
  @ApiProperty({ example: 1000 })
  code!: number;

  @ApiProperty({ example: 'Success' })
  message!: string;

  @ApiProperty({ format: 'date-time' })
  timestamp!: string;
}

/** Position of a page in a list; `content` is typed by ApiOkEnvelope. */
export class PageDto {
  @ApiProperty({ example: 1, description: 'Starts at 1, unlike the `page` parameter' })
  pageNumber!: number;

  @ApiProperty({ example: 10 })
  pageSize!: number;

  @ApiProperty({ example: 42 })
  totalElements!: number;

  @ApiProperty({ example: 5 })
  totalPages!: number;

  @ApiProperty()
  isFirst!: boolean;

  @ApiProperty()
  isLast!: boolean;

  @ApiProperty()
  hasNext!: boolean;

  @ApiProperty()
  hasPrevious!: boolean;
}

/**
 * Documents a success response as the envelope with `data` of the given
 * model, so generated clients (portal and console) get the real response
 * type. `status` is 201 for POST routes that create something, and 503 for a health check
 * that tells what is wrong in the usual answer.
 */
export function ApiOkEnvelope<T extends Type<unknown>>(
  model: T,
  options: { isArray?: boolean; isPage?: boolean; status?: 200 | 201 | 503 } = {},
) {
  const item = { $ref: getSchemaPath(model) };
  const list = { type: 'array', items: item };
  const page = {
    allOf: [
      { $ref: getSchemaPath(PageDto) },
      { type: 'object', required: ['content'], properties: { content: list } },
    ],
  };
  const data = options.isPage ? page : options.isArray ? list : item;
  return applyDecorators(
    ApiExtraModels(ApiEnvelopeDto, ...(options.isPage ? [PageDto] : []), model),
    ApiResponse({
      status: options.status ?? 200,
      description: { 200: 'OK', 201: 'Created', 503: 'Not ready' }[options.status ?? 200],
      schema: {
        allOf: [
          { $ref: getSchemaPath(ApiEnvelopeDto) },
          { type: 'object', required: ['data'], properties: { data } },
        ],
      },
    }),
  );
}

/** Documents an answer that only confirms: the envelope with `data: null`. */
export function ApiOkMessage() {
  return applyDecorators(
    ApiExtraModels(ApiEnvelopeDto),
    ApiResponse({
      status: 200,
      description: 'OK',
      schema: {
        allOf: [
          { $ref: getSchemaPath(ApiEnvelopeDto) },
          { type: 'object', required: ['data'], properties: { data: { nullable: true } } },
        ],
      },
    }),
  );
}

/** Documents a download: the file as it is, without the envelope. */
export function ApiOkFile(contentType: string) {
  return applyDecorators(
    ApiProduces(contentType),
    ApiResponse({
      status: 200,
      description: 'OK',
      schema: { type: 'string', format: 'binary' },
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
    .addGlobalParameters({
      in: 'header',
      name: 'Accept-Language',
      required: false,
      description: 'Language of messages and errors. Unsupported languages fall back to vi.',
      schema: { type: 'string', enum: [...SUPPORTED_LOCALES], default: DEFAULT_LOCALE },
    })
    .build();
  return SwaggerModule.createDocument(app, config);
}
