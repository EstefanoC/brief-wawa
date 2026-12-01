// The route form's working copy: inputs hold text, so a half-typed coordinate ("-0.") isn't lost.
// Everything here is pure, so it's tested without a browser (route-draft.spec.ts).

export type PointDraft = { name: string; lat: string; lng: string }
export type RouteErrors = { name?: string; points?: string; byPoint: Record<number, { lat?: string; lng?: string }> }

export const noErrors: RouteErrors = { byPoint: {} }

export function hasErrors(errors: RouteErrors): boolean {
  return Boolean(errors.name || errors.points || Object.keys(errors.byPoint).length)
}

// A point added with «Agregar punto» that has no coordinates yet.
export function isUnplaced(p: PointDraft): boolean {
  return p.lat.trim() === '' && p.lng.trim() === ''
}

// The point as the map draws it, or null while its coordinates are missing or invalid.
export function parsePoint(p: PointDraft): RoutePoint | null {
  const lat = Number(p.lat)
  const lng = Number(p.lng)
  if (p.lat.trim() === '' || p.lng.trim() === '' || !inRange(lat, 90) || !inRange(lng, 180)) return null
  return { name: p.name.trim() || undefined, lat, lng }
}

function inRange(value: number, limit: number): boolean {
  return Number.isFinite(value) && value >= -limit && value <= limit
}

function coordinateError(text: string, label: string, limit: number): string | undefined {
  if (text.trim() === '') return `Falta la ${label}`
  return inRange(Number(text), limit) ? undefined : `Debe ser un número entre -${limit} y ${limit}`
}

// Same rules as the API, checked here so errors show next to each field without a round trip.
export function validateRoute(name: string, points: PointDraft[]): RouteErrors {
  const errors: RouteErrors = { byPoint: {} }
  if (!name.trim()) errors.name = 'Escribe un nombre para la ruta'
  if (points.length < 2) errors.points = 'Una ruta necesita al menos 2 puntos'
  if (points.length > 100) errors.points = 'Una ruta admite como máximo 100 puntos'
  points.forEach((p, index) => {
    const lat = coordinateError(p.lat, 'latitud', 90)
    const lng = coordinateError(p.lng, 'longitud', 180)
    if (lat || lng) errors.byPoint[index] = { lat, lng }
  })
  return errors
}

// API route -> form drafts.
export function toDrafts(points: RoutePoint[]): PointDraft[] {
  return points.map((p) => ({ name: p.name ?? '', lat: String(p.lat), lng: String(p.lng) }))
}

// Form -> API body (call after validateRoute passed).
export function toRouteInput(name: string, points: PointDraft[]): RouteInput {
  return {
    name: name.trim(),
    points: points.map((p) => ({
      ...(p.name.trim() ? { name: p.name.trim() } : {}),
      lat: Number(p.lat),
      lng: Number(p.lng),
    })),
  }
}

// Compared with the snapshot taken on load, to tell whether there are unsaved changes.
export function snapshot(name: string, points: PointDraft[]): string {
  return JSON.stringify({ name, points })
}
