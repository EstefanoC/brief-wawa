// Libraries
import { z } from 'zod';

export const createUnitSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{2,20}$/, 'Entre 2 y 20 letras, números o guiones')
    .toUpperCase(),
  name: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((value) => value || undefined),
});

// Editing replaces code and name, and sends the version the client loaded (optimistic concurrency).
export const updateUnitSchema = createUnitSchema.extend({
  version: z.number().int().min(0),
});

// ?cascade=true deletes the unit together with its duties (only after the user confirmed).
export const cascadeSchema = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => value === 'true');

// 409 when deleting a unit that has duties: how many, and the warning to show before confirming.
export const unitHasDutiesSchema = z.object({
  statusCode: z.literal(409),
  errorCode: z.literal('UNIT_HAS_DUTIES'),
  duties: z.number().int(),
  message: z.string(),
});

export const unitResponseSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string().optional(),
  version: z.number().int(),
});
