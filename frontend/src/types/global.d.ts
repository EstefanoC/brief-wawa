// Types shared across the frontend, available in every file without an import.
// They mirror the API responses and bodies documented in Swagger (/docs).
// This file must not have top-level imports or exports, or its types stop being global.

type RoutePoint = { name?: string; lat: number; lng: number }
/** `version` goes up with every edit; an edit sends the version it loaded (see RouteUpdateInput). */
type Route = { id: string; name: string; points: RoutePoint[]; version: number; createdAt: string; updatedAt: string }
type RouteInput = { name: string; points: RoutePoint[] }
type RouteUpdateInput = RouteInput & { version: number }

/** `version` goes up with every edit; an edit sends the version it loaded. */
type Unit = { id: string; code: string; name?: string; version: number }
type UnitInput = { code: string; name?: string }
type UpdateUnitInput = UnitInput & { version: number }

type Duty = { id: string; routeId: string; unit: Unit; start: string; end: string }
type DutyInput = { routeId: string; unitId: string; start: string; end: string }

/** Body of a 409 when a unit already has an overlapping duty. */
type DutyConflict = { dutyId: string; start: string; end: string }
