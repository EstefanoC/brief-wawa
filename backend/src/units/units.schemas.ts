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

export const unitResponseSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string().optional(),
});
