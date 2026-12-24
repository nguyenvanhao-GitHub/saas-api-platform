import { NestExpressApplication } from '@nestjs/platform-express';
import Ajv, { ErrorObject, ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';
import { NextFunction, Request, Response } from 'express';
import { buildOpenApiDocument } from '../src/shared/http/openapi';

type JsonSchema = Record<string, unknown>;
type Answers = Record<string, { content?: Record<string, { schema?: JsonSchema }> }>;

/** Their extra fields are typed next to them, so they stay open for more. */
const OPEN_MODELS = ['ApiEnvelopeDto', 'PageDto'];

/** What did not match since the last look; contract-setup.ts fails the test that caused it. */
const problems: string[] = [];
export const takeContractProblems = (): string[] => problems.splice(0);

/** `GET /api/v1/api-keys/{id} 200` of every answer that was compared. */
export const comparedAnswers = new Set<string>();

/**
 * Compares every JSON success answer of the app with the OpenAPI document, whatever suite asks
 * for it. The console and the portal compile against types made from that document: a missing
 * field breaks a page, and a field nobody documented may be one that should not leave.
 */
export function checkContract(app: NestExpressApplication): void {
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const validators = new Map<string, ValidateFunction | null>();
  let paths: Record<string, Record<string, { responses?: Answers }>> | undefined;

  const validatorFor = (method: string, path: string, status: number) => {
    const key = `${method} ${path} ${status}`;
    const known = validators.get(key);
    if (known !== undefined) return known;
    if (!paths) {
      const document = buildOpenApiDocument(app);
      const schemas = { ...document.components?.schemas } as Record<string, JsonSchema>;
      for (const [name, schema] of Object.entries(schemas))
        if (!OPEN_MODELS.includes(name) && schema.type === 'object')
          schemas[name] = { additionalProperties: false, ...schema };
      ajv.addSchema(toJsonSchema({ components: { schemas } }), 'openapi');
      paths = document.paths as unknown as typeof paths;
    }
    const answer = paths?.[path]?.[method.toLowerCase()]?.responses?.[String(status)];
    const schema = answer?.content?.['application/json']?.schema;
    const validator = schema ? ajv.compile(toJsonSchema(schema)) : null;
    validators.set(key, validator);
    return validator;
  };

  app.use((req: Request, res: Response, next: NextFunction) => {
    const json = res.json.bind(res);
    res.json = (body: unknown) => {
      const route = (req.route as { path?: string } | undefined)?.path;
      if (route) {
        const path = route.replace(/:(\w+)/g, '{$1}');
        const answer = `${req.method} ${path} ${res.statusCode}`;
        const matches = validatorFor(req.method, path, res.statusCode);
        if (matches) {
          comparedAnswers.add(answer);
          if (!matches(JSON.parse(JSON.stringify(body))))
            problems.push(`${answer}: ${describe(matches.errors ?? [])}`);
        } else if (res.statusCode < 300) {
          problems.push(`${answer}: the document describes no JSON answer`);
        }
      }
      return json(body);
    };
    next();
  });
}

/** Each difference once, with the name of a field that should not be there. */
function describe(errors: ErrorObject[]): string {
  const lines = errors.map(({ instancePath, message, params }) => {
    const extra = (params as { additionalProperty?: string }).additionalProperty;
    return `${instancePath || '/'} ${message}${extra ? ` (${extra})` : ''}`;
  });
  return [...new Set(lines)].join(', ');
}

/**
 * Points `#/components/...` references at the schema registered as "openapi", and writes
 * OpenAPI's `nullable` in a way a JSON Schema validator understands.
 */
function toJsonSchema<T>(schema: T): T {
  return JSON.parse(
    JSON.stringify(schema).replace(/"#\/components\//g, '"openapi#/components/'),
    (_key, value) => {
      if (value?.nullable !== true) return value;
      const { nullable: _nullable, allOf, ...rest } = value;
      if (allOf) return { ...rest, anyOf: [{ allOf }, { type: 'null' }] };
      // "Always null": an answer that only confirms.
      if (!rest.type) return { ...rest, type: 'null' };
      return rest.enum ? { ...value, enum: [...new Set([...rest.enum, null])] } : value;
    },
  ) as T;
}
