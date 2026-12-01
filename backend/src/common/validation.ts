// NestJS
import type { ApiOkResponse } from '@nestjs/swagger';

// Libraries
import { z } from 'zod';

// @nestjs/swagger doesn't export SchemaObject; take it from the response options' `schema` field.
type ResponseOptions = NonNullable<Parameters<typeof ApiOkResponse>[0]>;
type SchemaObject = NonNullable<
  Extract<ResponseOptions, { schema?: unknown }>['schema']
>;

// Validation messages in Spanish: the frontend shows them to the user.
z.config(z.locales.es());

// 24 hex characters. Anything else would make Mongoose throw a CastError (a 500)
// instead of the 400 the request deserves.
export const objectId = z.string().regex(/^[0-9a-f]{24}$/, 'Id inválido');

/** OpenAPI schema of a response, from the same Zod schema that types it. */
export function openApi(schema: z.ZodType): SchemaObject {
  return z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io: 'output',
  }) as SchemaObject;
}
