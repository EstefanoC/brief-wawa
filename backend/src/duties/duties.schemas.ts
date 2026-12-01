// Libraries
import { z } from 'zod';

// Common
import { objectId } from '@common/validation.js';

// Units
import { unitResponseSchema } from '@units/units.schemas.js';

// ISO 8601 with an explicit offset (`Z` or `-05:00`): an hour without a zone is ambiguous.
const instant = z.iso.datetime({ offset: true });

/** Body to create a duty, and to edit one (PUT replaces route, unit and window). */
export const dutyInputSchema = z
  .object({ routeId: objectId, unitId: objectId, start: instant, end: instant })
  .refine((duty) => Date.parse(duty.end) > Date.parse(duty.start), {
    message: 'La hora de fin debe ser posterior a la de inicio',
    path: ['end'],
  });

export const dutyResponseSchema = z.object({
  id: z.string(),
  routeId: z.string(),
  unit: unitResponseSchema,
  start: z.iso.datetime(),
  end: z.iso.datetime(),
});

export const dutyOverlapSchema = z.object({
  statusCode: z.literal(409),
  errorCode: z.enum(['DUTY_OVERLAP', 'DUTY_CHANGED']),
  message: z.string(),
  conflict: z
    .object({
      dutyId: z.string(),
      start: z.iso.datetime(),
      end: z.iso.datetime(),
    })
    .optional(),
});
