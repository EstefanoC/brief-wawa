// Tells land from sea for a map click, offline and free: no request to Google or anyone else.
// Data: Natural Earth 1:50m land (public domain), built by scripts/build-land.mjs.
//
// It knows sea from land, not whether a road is nearby: that needs a paid service (Roads API).

/** Rings as flat [lng, lat, lng, lat, …]; the first ring is the outline, the rest are holes. */
export type LandPolygon = number[][]

/**
 * Clicks this close to the coast count as land. The 1:50m coastline is only accurate to a few
 * hundred metres, and rejecting a real stop at a port or a seafront is worse than accepting a
 * click a little offshore.
 */
export const COAST_TOLERANCE_KM = 2

const KM_PER_DEGREE = 111.32

type Indexed = { rings: number[][]; minLng: number; minLat: number; maxLng: number; maxLat: number }

export type LandIndex = { isOnLand: (point: RoutePoint) => boolean }

export function createLandIndex(polygons: LandPolygon[], toleranceKm = COAST_TOLERANCE_KM): LandIndex {
  // A bounding box per polygon skips almost all of them with four comparisons.
  const indexed: Indexed[] = polygons.map((rings) => {
    const outline = rings[0]
    let minLng = Infinity,
      minLat = Infinity,
      maxLng = -Infinity,
      maxLat = -Infinity
    for (let i = 0; i < outline.length; i += 2) {
      minLng = Math.min(minLng, outline[i])
      maxLng = Math.max(maxLng, outline[i])
      minLat = Math.min(minLat, outline[i + 1])
      maxLat = Math.max(maxLat, outline[i + 1])
    }
    return { rings, minLng, minLat, maxLng, maxLat }
  })

  return {
    isOnLand({ lat, lng }) {
      const dLat = toleranceKm / KM_PER_DEGREE
      const dLng = toleranceKm / (KM_PER_DEGREE * Math.max(Math.cos((lat * Math.PI) / 180), 0.01))
      let nearCoast = false
      for (const p of indexed) {
        if (lng < p.minLng - dLng || lng > p.maxLng + dLng || lat < p.minLat - dLat || lat > p.maxLat + dLat) continue
        const insideBox = lng >= p.minLng && lng <= p.maxLng && lat >= p.minLat && lat <= p.maxLat
        if (insideBox && insideRing(p.rings[0], lng, lat) && !p.rings.slice(1).some((h) => insideRing(h, lng, lat))) {
          return true
        }
        if (!nearCoast && toleranceKm > 0) {
          nearCoast = p.rings.some((ring) => distanceToRingKm(ring, lng, lat) <= toleranceKm)
        }
      }
      return nearCoast
    },
  }
}

/** Ray casting: count how many edges a ray going east from the point crosses. */
function insideRing(ring: number[], lng: number, lat: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i],
      yi = ring[i + 1],
      xj = ring[j],
      yj = ring[j + 1]
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Shortest distance from the point to the ring's edges, in km (flat projection: fine at this scale). */
function distanceToRingKm(ring: number[], lng: number, lat: number): number {
  const kx = KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180)
  const ky = KM_PER_DEGREE
  let best = Infinity
  for (let i = 0; i + 3 < ring.length; i += 2) {
    const ax = (ring[i] - lng) * kx,
      ay = (ring[i + 1] - lat) * ky
    const bx = (ring[i + 2] - lng) * kx,
      by = (ring[i + 3] - lat) * ky
    const dx = bx - ax,
      dy = by - ay
    const t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy))
  }
  return best
}

let loading: Promise<LandIndex | null> | undefined

/**
 * Downloads and indexes the land data once (~320 KB compressed). If it can't be loaded, returns
 * null and the caller lets the click through: a missing file must never block creating routes.
 */
export function loadLand(): Promise<LandIndex | null> {
  loading ??= fetch('/data/land.json')
    .then((r) => (r.ok ? (r.json() as Promise<LandPolygon[]>) : Promise.reject(new Error(String(r.status)))))
    .then((polygons) => createLandIndex(polygons))
    .catch(() => {
      loading = undefined // try again on the next click
      return null
    })
  return loading
}
