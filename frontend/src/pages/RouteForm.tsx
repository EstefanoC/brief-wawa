// React
import { Link, useNavigate, useParams } from 'react-router'
import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react'

// API
import { api, ApiError, errorMessage } from '@/api'

// Components
import { RouteMap } from '@components/RouteMap'
import { ErrorBox, Loading } from '@components/Feedback'
import { Toast, type ToastMessage } from '@components/Toast'
import { PointEditorItem } from '@components/PointEditorItem'

// Hook
import { useTitle } from '@/useTitle'

// Utils
import { loadLand } from '@utils/land'
import {
  hasErrors,
  isUnplaced,
  noErrors,
  parsePoint,
  snapshot,
  toDrafts,
  toRouteInput,
  validateRoute,
  type PointDraft,
  type RouteErrors,
} from '@utils/route-draft'

// Config
import { mapsEnabled } from '@/config'

// Create (/routes/new) or edit (/routes/:id/edit) a route: a name and an ordered list of points.
export function RouteForm() {
  const { id } = useParams()
  const editing = Boolean(id)
  useTitle(editing ? 'Editar ruta' : 'Nueva ruta')
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [points, setPoints] = useState<PointDraft[]>([])
  const [loaded, setLoaded] = useState(!editing)
  const [errors, setErrors] = useState<RouteErrors>(noErrors)
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const listRef = useRef<HTMLOListElement>(null)
  // Content on load, to tell whether there are unsaved changes.
  const [saved, setSaved] = useState(snapshot('', []))
  const dirty = loaded && !saving && snapshot(name, points) !== saved
  // Version on load: saving sends it back, so a concurrent edit is a 409 ROUTE_CHANGED, not a silent overwrite.
  const [version, setVersion] = useState(0)
  const [stale, setStale] = useState(false)

  const loadRoute = useCallback((routeId: string) => {
    api.routes.get(routeId).then(
      (route) => {
        const drafts = toDrafts(route.points)
        setServerError('')
        setStale(false)
        setName(route.name)
        setPoints(drafts)
        setVersion(route.version)
        setSaved(snapshot(route.name, drafts))
        setErrors(noErrors)
        setLoaded(true)
      },
      (e: unknown) => setServerError(errorMessage(e)),
    )
  }, [])

  useEffect(() => {
    if (id) loadRoute(id)
  }, [id, loadRoute])

  // Closing or reloading the tab with unsaved changes asks first (in-app links don't: that needs a data router).
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Load the land data with the form, so the first map click is checked without waiting.
  useEffect(() => {
    if (mapsEnabled) void loadLand()
  }, [])

  // null = not on the map yet; the map keeps each point's list number.
  const parsed = points.map(parsePoint)
  // The next map click places this point instead of adding another one.
  const pending = points.findIndex(isUnplaced)

  async function placeFromMap(point: RoutePoint) {
    const land = await loadLand()
    // If the data couldn't load, the click goes through: never block the form.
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
    // Recomputed on the latest state: two quick clicks can't place the same pending point.
    setPoints((current) => {
      const target = current.findIndex(isUnplaced)
      if (target === -1) return [...current, { name: '', lat, lng }]
      return current.map((p, i) => (i === target ? { ...p, lat, lng } : p))
    })
    setAnnouncement(pending === -1 ? `Punto ${points.length + 1} agregado` : `Punto ${pending + 1} ubicado en el mapa`)
  }

  // Adds an empty point and focuses its first field.
  function addPoint() {
    setPoints((current) => [...current, { name: '', lat: '', lng: '' }])
    setAnnouncement(`Punto ${points.length + 1} agregado`)
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus())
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
    // Keep the focus on the same arrow of the moved point.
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
    const found = validateRoute(name, points)
    setErrors(found)
    if (hasErrors(found)) {
      // Focus the first invalid field.
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    const input = toRouteInput(name, points)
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

  // Rendered twice, CSS shows one: under the sticky map on desktop, at the end on mobile.
  // The hidden copy is display:none, so the focus order always matches the layout.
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
                  {points.map((point, index) => (
                    <PointEditorItem
                      key={index}
                      point={point}
                      index={index}
                      total={points.length}
                      pending={index === pending}
                      errors={errors.byPoint[index] ?? {}}
                      onChange={(field, value) => updatePoint(index, field, value)}
                      onMove={(delta) => movePoint(index, delta)}
                      onRemove={() => removePoint(index)}
                    />
                  ))}
                </ol>
              )}
              {errors.points && (
                <p className="field__error" role="alert">
                  {errors.points}
                </p>
              )}
              <button type="button" className="button" onClick={addPoint}>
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
