// Backend types available without an import, inferred from the Zod schemas (single source of truth).
// No top-level import/export here, or the types stop being global.

type Infer<T> = import('zod').infer<T>;

// Validated environment variables.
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

// Body to create a duty, and to edit one (PUT replaces route, unit and window).
type DutyInput = Infer<
  typeof import('@duties/duties.schemas.js').dutyInputSchema
>;
type DutyResponse = Infer<
  typeof import('@duties/duties.schemas.js').dutyResponseSchema
>;
