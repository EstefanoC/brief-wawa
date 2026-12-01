// Types shared across the frontend, available in every file without an import.
// They mirror the API responses and bodies documented in Swagger (/docs).
// This file must not have top-level imports or exports, or its types stop being global.

type RoutePoint = { name?: string; lat: number; lng: number }
type Route = { id: string; name: string; points: RoutePoint[]; createdAt: string; updatedAt: string }
type RouteInput = { name: string; points: RoutePoint[] }

type Unit = { id: string; code: string; name?: string }
type UnitInput = { code: string; name?: string }

type Duty = { id: string; routeId: string; unit: Unit; start: string; end: string }
type DutyInput = { routeId: string; unitId: string; start: string; end: string }

/** Body of a 409 when a unit already has an overlapping duty. */
type DutyConflict = { dutyId: string; start: string; end: string }
