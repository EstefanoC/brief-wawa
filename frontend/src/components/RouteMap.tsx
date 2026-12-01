import { AdvancedMarker, APIProvider, Map, Pin, Polyline, useMap, type MapMouseEvent } from '@vis.gl/react-google-maps'
import { useEffect, useRef } from 'react'
import { mapId, mapsApiKey as apiKey } from '../config'

type Props = {
  points: RoutePoint[]
  /** When set, clicking the map adds a point there (route form). */
  onAddPoint?: (point: RoutePoint) => void
  label: string
}

/**
 * The route's points, numbered in order and joined by a line. The line connects the points
 * directly: the brief defines a route as an ordered list of points, not a road path.
 *
 * The map can't be read by a screen reader, so every page that shows one also lists the points
 * as text.
 */
export function RouteMap({ points, onAddPoint, label }: Props) {
  if (!apiKey) {
    return (
      <div className="map map--empty" role="note">
        <p>
          Mapa no disponible: falta <code>VITE_GOOGLE_MAPS_API_KEY</code> en <code>frontend/.env</code>.
          {onAddPoint ? ' Puedes escribir las coordenadas en la lista.' : ' Los puntos se muestran en la lista.'}
        </p>
      </div>
    )
  }

  const path = points.map(({ lat, lng }) => ({ lat, lng }))
  // Google Maps takes colors as props, not CSS: read them from the brand tokens in index.css.
  const color = {
    line: cssVar('--primary'),
    pin: cssVar('--accent'),
    pinBorder: cssVar('--primary-strong'),
    pinText: cssVar('--on-accent'),
  }
  return (
    <APIProvider apiKey={apiKey} language="es">
      <section className="map" aria-label={label}>
        <Map
          mapId={mapId}
          defaultCenter={{ lat: 0, lng: 0 }}
          defaultZoom={2}
          gestureHandling="cooperative"
          clickableIcons={false}
          internalUsageAttributionIds={['gmp_git_agentskills_v1']}
          onClick={
            onAddPoint &&
            ((event: MapMouseEvent) => {
              const latLng = event.detail.latLng
              if (latLng) onAddPoint({ lat: round(latLng.lat), lng: round(latLng.lng) })
            })
          }
        >
          {path.length > 1 && <Polyline path={path} strokeColor={color.line} strokeOpacity={0.9} strokeWeight={4} />}
          {points.map((point, index) => (
            <AdvancedMarker
              key={index}
              position={{ lat: point.lat, lng: point.lng }}
              title={`${index + 1}. ${point.name ?? 'Punto sin nombre'}`}
            >
              <Pin
                background={color.pin}
                borderColor={color.pinBorder}
                glyphColor={color.pinText}
                glyphText={String(index + 1)}
              />
            </AdvancedMarker>
          ))}
          <FitToPoints points={path} />
        </Map>
      </section>
    </APIProvider>
  )
}

/** Frames all points when the set of points first becomes available or its size changes. */
function FitToPoints({ points }: { points: google.maps.LatLngLiteral[] }) {
  const map = useMap()
  // Re-frame only when points are added or removed, not on every edit of a coordinate:
  // the effect reads the latest points through a ref and depends on the count alone.
  const latest = useRef(points)
  useEffect(() => {
    latest.current = points // runs before the effect below, which is declared after it
  })
  const count = points.length
  useEffect(() => {
    const current = latest.current
    if (!map || count === 0) return
    if (count === 1) {
      map.setCenter(current[0])
      map.setZoom(14)
      return
    }
    const bounds = new google.maps.LatLngBounds()
    for (const point of current) bounds.extend(point)
    map.fitBounds(bounds, 48)
  }, [map, count])
  return null
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6
}

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}
