// Types shared across the backend, available in every file without an import.
//
// Each one is inferred from the Zod schema that validates the request and documents it in
// Swagger, so the schema stays the single source of truth: change the schema, the type follows.
// This file must not have top-level imports or exports, or its types stop being global.

type Infer<T> = import('zod').infer<T>;

/** Validated environment variables. */
type Env = Infer<typeof import('@/config.js').envSchema>;

type RouteInput = Infer<
  typeof import('@routes/routes.schemas.js').routeInputSchema
>;
type RouteUpdateInput = Infer<
  typeof import('@routes/routes.schemas.js').routeUpdateSchema
>;
type RouteResponse = Infer<
  typeof import('@routes/routes.schemas.js').routeResponseSchema
>;

type CreateUnitInput = Infer<
  typeof import('@units/units.schemas.js').createUnitSchema
>;
type UpdateUnitInput = Infer<
  typeof import('@units/units.schemas.js').updateUnitSchema
>;
type UnitResponse = Infer<
  typeof import('@units/units.schemas.js').unitResponseSchema
>;

/** Body to create a duty, and to edit one (PUT replaces route, unit and window). */
type DutyInput = Infer<
  typeof import('@duties/duties.schemas.js').dutyInputSchema
>;
type DutyResponse = Infer<
  typeof import('@duties/duties.schemas.js').dutyResponseSchema
>;
