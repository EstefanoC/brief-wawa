// React
import { Link, useNavigate, useParams } from 'react-router'
import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react'

// API
import { api, ApiError, errorMessage } from '@/api'

// Components
import { Icon } from '@components/Icon'
import { RouteMap } from '@components/RouteMap'
import { ErrorBox, Loading } from '@components/Feedback'
import { Toast, type ToastMessage } from '@components/Toast'

// Hook
import { useTitle } from '@/useTitle'

// Utils
import { loadLand } from '@/land'

// Config
import { mapsEnabled } from '@/config'

// Inputs hold text so a half-typed coordinate ("-0.") isn't lost; it's parsed on submit.
type PointDraft = { name: string; lat: string; lng: string }
type Errors = { name?: string; points?: string; byPoint: Record<number, { lat?: string; lng?: string }> }

const noErrors: Errors = { byPoint: {} }

/** Create (`/routes/new`) or edit (`/routes/:id/edit`) a route: a name and an ordered list of points. */
export function RouteForm() {
  const { id } = useParams()
  const editing = Boolean(id)
  useTitle(editing ? 'Editar ruta' : 'Nueva ruta')
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [points, setPoints] = useState<PointDraft[]>([])
  const [loaded, setLoaded] = useState(!editing)
  const [errors, setErrors] = useState<Errors>(noErrors)
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const listRef = useRef<HTMLOListElement>(null)
  // What the form held when it opened, to tell whether there are unsaved changes.
  const [saved, setSaved] = useState(snapshot('', []))
  const dirty = loaded && !saving && snapshot(name, points) !== saved
  // The version this form loaded. Saving sends it back: if someone else saved the route in the
  // meantime, the API answers 409 ROUTE_CHANGED instead of silently overwriting their changes.
  const [version, setVersion] = useState(0)
  const [stale, setStale] = useState(false)

  const loadRoute = useCallback((routeId: string) => {
    api.routes.get(routeId).then(
      (route) => {
        setServerError('')
        setStale(false)
        const loadedPoints = route.points.map((p) => ({ name: p.name ?? '', lat: String(p.lat), lng: String(p.lng) }))
        setName(route.name)
        setPoints(loadedPoints)
        setVersion(route.version)
        setSaved(snapshot(route.name, loadedPoints))
        setErrors(noErrors)
        setLoaded(true)
      },
      (e: unknown) => setServerError(errorMessage(e)),
    )
  }, [])

  useEffect(() => {
    if (id) loadRoute(id)
  }, [id, loadRoute])

  // Closing or reloading the tab with unsaved changes asks first. (Links inside the app don't:
  // that needs React Router's data router, which this MVP doesn't use.)
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // null = not on the map yet (no valid coordinates). The map keeps each point's list number.
  const parsed = points.map(parsePoint)
  // The first point added with "Agregar punto" that still has no coordinates: the next map click
  // places it, instead of adding yet another point.
  const pending = points.findIndex(isUnplaced)

  // Download the land data as the form opens, so the first click is checked without waiting.
  useEffect(() => {
    if (mapsEnabled) void loadLand()
  }, [])

  async function placeFromMap(point: RoutePoint) {
    const land = await loadLand()
    // If the data couldn't load (land === null), the click goes through: never block the form.
    if (land && !land.isOnLand(point)) {
      setToast({
        id: Date.now(),
        text: 'No se puede agregar un punto en el mar. Haz clic sobre tierra firme o escribe las coordenadas.',
      })
      return
    }
    setToast(null)
    const lat = String(point.lat)
    const lng = String(point.lng)
    // Recomputed on the latest state: two quick clicks can't both place the same pending point.
    setPoints((current) => {
      const target = current.findIndex(isUnplaced)
      if (target === -1) return [...current, { name: '', lat, lng }]
      return current.map((p, i) => (i === target ? { ...p, lat, lng } : p))
    })
    setAnnouncement(pending === -1 ? `Punto ${points.length + 1} agregado` : `Punto ${pending + 1} ubicado en el mapa`)
  }

  function addPoint(point?: RoutePoint) {
    setPoints((current) => [
      ...current,
      { name: '', lat: point ? String(point.lat) : '', lng: point ? String(point.lng) : '' },
    ])
    setAnnouncement(`Punto ${points.length + 1} agregado`)
    if (!point) {
      // Typing a point by hand: move the focus to its first field.
      requestAnimationFrame(() => listRef.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus())
    }
  }

  function updatePoint(index: number, field: keyof PointDraft, value: string) {
    setPoints((current) => current.map((p, i) => (i === index ? { ...p, [field]: value } : p)))
  }

  function movePoint(index: number, delta: -1 | 1) {
    const target = index + delta
    setPoints((current) => {
      const next = [...current]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
    setAnnouncement(`Punto movido a la posición ${target + 1}`)
    // Keep the focus on the same arrow button of the moved point.
    requestAnimationFrame(() =>
      listRef.current
        ?.querySelectorAll('li')
        [target]?.querySelector<HTMLButtonElement>(`[data-move="${delta}"]:not(:disabled)`)
        ?.focus(),
    )
  }

  function removePoint(index: number) {
    setPoints((current) => current.filter((_, i) => i !== index))
    setAnnouncement(`Punto ${index + 1} eliminado`)
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setServerError('')
    const found = validate(name, points)
    setErrors(found)
    if (found.name || found.points || Object.keys(found.byPoint).length > 0) {
      // Focus the first invalid field so keyboard and screen reader users land on the problem.
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    const input = {
      name: name.trim(),
      points: points.map((p) => ({
        ...(p.name.trim() ? { name: p.name.trim() } : {}),
        lat: Number(p.lat),
        lng: Number(p.lng),
      })),
    }
    setSaving(true)
    try {
      const route = id ? await api.routes.update(id, { ...input, version }) : await api.routes.create(input)
      navigate(`/routes/${route.id}`)
    } catch (e) {
      setServerError(errorMessage(e))
      setStale(e instanceof ApiError && e.errorCode === 'ROUTE_CHANGED')
      setSaving(false)
    }
  }

  if (!loaded) {
    return serverError ? <ErrorBox>{serverError}</ErrorBox> : <Loading what="la ruta" />
  }

  // Rendered in two places and CSS shows one: under the map on desktop (sticky with it), at the
  // end on mobile. The hidden copy is display:none, so the focus order always matches the layout.
  let submitLabel = editing ? 'Guardar cambios' : 'Crear ruta'
  if (saving) submitLabel = 'Guardando…'
  const actions = (
    <div className="actions">
      <button type="submit" className="button button--primary" disabled={saving}>
        {submitLabel}
      </button>
      <Link to={id ? `/routes/${id}` : '/'} className="button">
        Cancelar
      </Link>
    </div>
  )

  return (
    <>
      <p className="breadcrumb">
        <Link to={id ? `/routes/${id}` : '/'}>← {id ? 'Volver al detalle' : 'Rutas'}</Link>
      </p>
      <h1>{editing ? 'Editar ruta' : 'Nueva ruta'}</h1>

      <form className="stack" onSubmit={submit} noValidate>
        <ErrorBox>
          {serverError && (
            <>
              <p>{serverError}.</p>
              {stale && id && (
                <p>
                  Tus cambios siguen en pantalla; anótalos si los necesitas.{' '}
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => loadRoute(id)}
                    disabled={saving}
                  >
                    Cargar la versión actual
                  </button>
                </p>
              )}
            </>
          )}
        </ErrorBox>

        <div className="field">
          <label htmlFor="route-name">Nombre de la ruta</label>
          <input
            id="route-name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'route-name-error' : undefined}
          />
          {errors.name && (
            <p id="route-name-error" className="field__error">
              {errors.name}
            </p>
          )}
        </div>

        <div className="points">
          <h2 className="points__title">Puntos, en orden de recorrido</h2>
          <p className="muted" id="points-help">
            {!mapsEnabled
              ? 'Agrega los puntos y escribe sus coordenadas. Mínimo 2.'
              : pending === -1
                ? 'Haz clic en el mapa para agregar un punto, o usa «Agregar punto» y escribe sus coordenadas. Mínimo 2.'
                : `El próximo clic en el mapa ubica el punto ${pending + 1}. También puedes escribir sus coordenadas.`}
          </p>

          <div className="split">
            <div className="route-form__aside">
              <RouteMap points={parsed} onMapClick={placeFromMap} label="Mapa para agregar y ubicar puntos" />
              <div className="route-form__actions route-form__actions--desktop">{actions}</div>
            </div>

            <fieldset aria-describedby="points-help">
              <legend className="visually-hidden">Puntos, en orden de recorrido</legend>
              {points.length > 0 && (
                <ol className="point-editor" ref={listRef}>
                  {points.map((point, index) => {
                    const n = index + 1
                    const pointErrors = errors.byPoint[index] ?? {}
                    return (
                      <li
                        key={index}
                        className={
                          index === pending ? 'point-editor__item point-editor__item--pending' : 'point-editor__item'
                        }
                      >
                        <span className="badge" aria-hidden="true">
                          {n}
                        </span>
                        <div className="point-editor__fields">
                          <div className="field field--wide">
                            <label htmlFor={`p${index}-name`}>Nombre del punto {n} (opcional)</label>
                            <input
                              id={`p${index}-name`}
                              name={`points.${index}.name`}
                              value={point.name}
                              onChange={(e) => updatePoint(index, 'name', e.target.value)}
                              autoComplete="off"
                            />
                          </div>
                          {(['lat', 'lng'] as const).map((axis) => (
                            <div className="field" key={axis}>
                              <label htmlFor={`p${index}-${axis}`}>{axis === 'lat' ? 'Latitud' : 'Longitud'}</label>
                              <input
                                id={`p${index}-${axis}`}
                                name={`points.${index}.${axis}`}
                                value={point[axis]}
                                onChange={(e) => updatePoint(index, axis, e.target.value)}
                                inputMode="decimal"
                                autoComplete="off"
                                spellCheck={false}
                                aria-invalid={pointErrors[axis] ? true : undefined}
                                aria-describedby={pointErrors[axis] ? `p${index}-${axis}-error` : undefined}
                              />
                              {pointErrors[axis] && (
                                <p id={`p${index}-${axis}-error`} className="field__error">
                                  {pointErrors[axis]}
                                </p>
                              )}
                            </div>
                          ))}
                          {index === pending && (
                            <p className="field__help field--wide">
                              {mapsEnabled
                                ? 'Sin ubicar: haz clic en el mapa o escribe sus coordenadas.'
                                : 'Sin ubicar: escribe sus coordenadas.'}
                            </p>
                          )}
                        </div>
                        <div className="point-editor__actions">
                          <button
                            type="button"
                            className="button button--icon"
                            data-move="-1"
                            onClick={() => movePoint(index, -1)}
                            disabled={index === 0}
                            aria-label={`Subir punto ${n}`}
                          >
                            <Icon name="up" />
                          </button>
                          <button
                            type="button"
                            className="button button--icon"
                            data-move="1"
                            onClick={() => movePoint(index, 1)}
                            disabled={index === points.length - 1}
                            aria-label={`Bajar punto ${n}`}
                          >
                            <Icon name="down" />
                          </button>
                          <button
                            type="button"
                            className="button button--icon button--danger-text"
                            onClick={() => removePoint(index)}
                            aria-label={`Quitar punto ${n}`}
                          >
                            <Icon name="close" />
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
              {errors.points && (
                <p className="field__error" role="alert">
                  {errors.points}
                </p>
              )}
              <button type="button" className="button" onClick={() => addPoint()}>
                Agregar punto
              </button>
            </fieldset>
          </div>
        </div>

        <p className="visually-hidden" aria-live="polite">
          {announcement}
        </p>

        <div className="route-form__actions route-form__actions--mobile">{actions}</div>
      </form>
      <Toast toast={toast} onClose={closeToast} />
    </>
  )
}

/** A point added with «Agregar punto» that has no coordinates yet. */
function isUnplaced(p: PointDraft): boolean {
  return p.lat.trim() === '' && p.lng.trim() === ''
}

function parsePoint(p: PointDraft): RoutePoint | null {
  const lat = Number(p.lat)
  const lng = Number(p.lng)
  if (p.lat.trim() === '' || p.lng.trim() === '' || !inRange(lat, 90) || !inRange(lng, 180)) return null
  return { name: p.name.trim() || undefined, lat, lng }
}

function inRange(value: number, limit: number): boolean {
  return Number.isFinite(value) && value >= -limit && value <= limit
}

// Same rules as the API; checked here so errors appear next to each field without a round trip.
function validate(name: string, points: PointDraft[]): Errors {
  const errors: Errors = { byPoint: {} }
  if (!name.trim()) errors.name = 'Escribe un nombre para la ruta'
  if (points.length < 2) errors.points = 'Una ruta necesita al menos 2 puntos'
  if (points.length > 100) errors.points = 'Una ruta admite como máximo 100 puntos'
  points.forEach((p, index) => {
    const lat =
      p.lat.trim() === ''
        ? 'Falta la latitud'
        : inRange(Number(p.lat), 90)
          ? undefined
          : 'Debe ser un número entre -90 y 90'
    const lng =
      p.lng.trim() === ''
        ? 'Falta la longitud'
        : inRange(Number(p.lng), 180)
          ? undefined
          : 'Debe ser un número entre -180 y 180'
    if (lat || lng) errors.byPoint[index] = { lat, lng }
  })
  return errors
}

function snapshot(name: string, points: PointDraft[]): string {
  return JSON.stringify({ name, points })
}
