// Libraries
import { z } from 'zod';

const point = z.object({
  // An empty name counts as no name.
  name: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((value) => value || undefined),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

// Create and edit share one schema: editing replaces the name and the whole ordered list of points.
export const routeInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  points: z.array(point).min(2, 'Una ruta necesita al menos 2 puntos').max(100),
});

// Editing also sends the version the client loaded (optimistic concurrency).
export const routeUpdateSchema = routeInputSchema.extend({
  version: z.number().int().min(0),
});

export const routeResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  points: z.array(
    z.object({ name: z.string().optional(), lat: z.number(), lng: z.number() }),
  ),
  version: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
