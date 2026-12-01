// React
import { Link, useNavigate, useParams } from 'react-router'
import { useCallback, useEffect, useRef, useState, type SubmitEvent, type RefObject } from 'react'

// API
import { api, ApiError, errorMessage } from '@/api'

// Components
import { RouteMap } from '@components/RouteMap'
import { ErrorBox, Loading } from '@components/Feedback'

// Hook
import { useTitle } from '@/useTitle'

// Utils
import { formatCoord, formatWindow, fromLocalInput, toLocalInput } from '@/format'

/** Route detail: its points on the map and as a list, plus the duties assigned to it. */
export function RouteDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [route, setRoute] = useState<Route>()
  const [duties, setDuties] = useState<Duty[]>()
  const [units, setUnits] = useState<Unit[]>()
  const [loadError, setLoadError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  useTitle(route?.name ?? 'Ruta')

  const loadDuties = useCallback(() => api.duties.listByRoute(id).then(setDuties), [id])

  useEffect(() => {
    Promise.all([api.routes.get(id), loadDuties(), api.units.list()]).then(
      ([loadedRoute, , loadedUnits]) => {
        setRoute(loadedRoute)
        setUnits(loadedUnits)
      },
      (e: unknown) => setLoadError(errorMessage(e)),
    )
  }, [id, loadDuties])

  async function deleteRoute() {
    if (!route || !window.confirm(`¿Eliminar la ruta «${route.name}»?`)) return
    setDeleteError('')
    try {
      await api.routes.remove(route.id)
      navigate('/')
    } catch (e) {
      setDeleteError(
        e instanceof ApiError && e.status === 409
          ? 'No se puede eliminar: la ruta tiene duties asignados. Elimínalos primero.'
          : errorMessage(e),
      )
    }
  }

  if (loadError) {
    return (
      <>
        <ErrorBox>{loadError}</ErrorBox>
        <Link to="/">← Rutas</Link>
      </>
    )
  }
  if (!route || !duties || !units) return <Loading what="la ruta" />

  return (
    <>
      <p className="breadcrumb">
        <Link to="/">← Rutas</Link>
      </p>
      <div className="page-head">
        <h1>{route.name}</h1>
        <div className="actions">
          <Link to={`/routes/${route.id}/edit`} className="button">
            Editar ruta
          </Link>
          <button type="button" className="button button--danger" onClick={deleteRoute}>
            Eliminar
          </button>
        </div>
      </div>
      <ErrorBox>{deleteError}</ErrorBox>

      <div className="split">
        <RouteMap points={route.points} label={`Mapa de la ruta ${route.name}`} />
        <section aria-labelledby="points-title">
          <h2 id="points-title">Puntos ({route.points.length})</h2>
          <ol className="point-list">
            {route.points.map((point, index) => (
              <li key={index}>
                <span className="badge" aria-hidden="true">
                  {index + 1}
                </span>
                <span>
                  <strong>{point.name ?? 'Punto sin nombre'}</strong>
                  <span className="muted small coords" translate="no">
                    {formatCoord(point.lat)}, {formatCoord(point.lng)}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <DutiesSection route={route} duties={duties} units={units} reload={loadDuties} />
    </>
  )
}

type DutiesProps = { route: Route; duties: Duty[]; units: Unit[]; reload: () => Promise<void> }

function DutiesSection({ route, duties, units, reload }: DutiesProps) {
  const [editing, setEditing] = useState<Duty | null>(null)
  const [listError, setListError] = useState('')
  const [status, setStatus] = useState('')
  const [conflict, setConflict] = useState<DutyConflict | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  function startEdit(duty: Duty) {
    setEditing(duty)
    setConflict(null)
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: 'nearest' })
      formRef.current?.querySelector('select')?.focus()
    })
  }

  async function remove(duty: Duty) {
    if (!window.confirm(`¿Eliminar el duty de ${duty.unit.code} (${formatWindow(duty.start, duty.end)})?`)) return
    setListError('')
    try {
      await api.duties.remove(duty.id)
      if (editing?.id === duty.id) setEditing(null)
      setConflict(null)
      await reload()
      setStatus(`Duty de ${duty.unit.code} eliminado`)
    } catch (e) {
      setListError(errorMessage(e))
    }
  }

  async function saved(message: string) {
    setEditing(null)
    setConflict(null)
    await reload()
    setStatus(message)
  }

  return (
    <section className="duties" aria-labelledby="duties-title">
      <h2 id="duties-title">Duties de esta ruta</h2>

      <DutyForm
        key={editing?.id ?? 'new'}
        formRef={formRef}
        routeId={route.id}
        units={units}
        duty={editing}
        onCancel={() => {
          setEditing(null)
          setConflict(null)
        }}
        onSaved={saved}
        onConflict={setConflict}
      />

      <p className="visually-hidden" role="status">
        {status}
      </p>
      <ErrorBox>{listError}</ErrorBox>

      {duties.length === 0 ? (
        <p className="empty">Esta ruta todavía no tiene duties.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">Duties de la ruta {route.name}, por hora de inicio</caption>
            <thead>
              <tr>
                <th scope="col">Unidad</th>
                <th scope="col">Horario</th>
                <th scope="col">
                  <span className="visually-hidden">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {duties.map((duty) => {
                const inConflict = conflict?.dutyId === duty.id
                return (
                  <tr
                    key={duty.id}
                    className={inConflict ? 'is-conflict' : editing?.id === duty.id ? 'is-editing' : undefined}
                  >
                    <td>
                      <strong translate="no">{duty.unit.code}</strong>
                      {duty.unit.name && <span className="muted small"> {duty.unit.name}</span>}
                      {inConflict && <span className="tag tag--conflict">Se solapa</span>}
                      {editing?.id === duty.id && <span className="tag">Editando</span>}
                    </td>
                    <td>{formatWindow(duty.start, duty.end)}</td>
                    <td className="table__actions">
                      <button type="button" className="button button--small" onClick={() => startEdit(duty)}>
                        Editar<span className="visually-hidden"> duty de {duty.unit.code}</span>
                      </button>
                      <button
                        type="button"
                        className="button button--small button--danger-text"
                        onClick={() => remove(duty)}
                      >
                        Eliminar<span className="visually-hidden"> duty de {duty.unit.code}</span>
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

type DutyFormProps = {
  formRef: RefObject<HTMLFormElement | null>
  routeId: string
  units: Unit[]
  duty: Duty | null
  onCancel: () => void
  onSaved: (message: string) => Promise<void>
  onConflict: (conflict: DutyConflict | null) => void
}

/** Assign a duty (unit + window) to the route, or edit one. Remounted per duty via `key`. */
function DutyForm({ formRef, routeId, units, duty, onCancel, onSaved, onConflict }: DutyFormProps) {
  const [unitId, setUnitId] = useState(duty?.unit.id ?? '')
  const [start, setStart] = useState(duty ? toLocalInput(duty.start) : '')
  const [end, setEnd] = useState(duty ? toLocalInput(duty.end) : '')
  const [fieldErrors, setFieldErrors] = useState<{ unit?: string; start?: string; end?: string }>({})
  const [error, setError] = useState<{ message: string; conflict?: DutyConflict } | null>(null)
  const [saving, setSaving] = useState(false)

  if (units.length === 0) {
    return (
      <div className="card">
        <p>
          Para asignar un duty hace falta al menos una unidad. <Link to="/units">Crear una unidad</Link>.
        </p>
      </div>
    )
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    onConflict(null)
    const found = {
      unit: unitId ? undefined : 'Elige una unidad',
      start: start ? undefined : 'Indica la hora de inicio',
      end: !end
        ? 'Indica la hora de fin'
        : start && end <= start
          ? 'La hora de fin debe ser posterior a la de inicio'
          : undefined,
    }
    setFieldErrors(found)
    if (found.unit || found.start || found.end) {
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    const input = { routeId, unitId, start: fromLocalInput(start), end: fromLocalInput(end) }
    setSaving(true)
    try {
      const result = duty ? await api.duties.update(duty.id, input) : await api.duties.create(input)
      await onSaved(
        `Duty de ${result.unit.code} ${duty ? 'actualizado' : 'asignado'}: ${formatWindow(result.start, result.end)}`,
      )
      if (!duty) {
        setStart('')
        setEnd('')
      }
    } catch (e) {
      if (e instanceof ApiError && e.errorCode === 'DUTY_OVERLAP') {
        setError({ message: e.message, conflict: e.conflict })
        onConflict(e.conflict ?? null)
      } else {
        setError({ message: errorMessage(e) })
      }
    } finally {
      setSaving(false)
    }
  }

  const title = duty ? `Editar duty de ${duty.unit.code}` : 'Asignar un duty'
  return (
    <form ref={formRef} className="card stack duty-form" onSubmit={submit} noValidate aria-label={title}>
      <h3>{title}</h3>
      <div className="duty-form__fields">
        <div className="field">
          <label htmlFor="duty-unit">Unidad</label>
          <select
            id="duty-unit"
            name="unitId"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            aria-invalid={fieldErrors.unit ? true : undefined}
            aria-describedby={fieldErrors.unit ? 'duty-unit-error' : undefined}
          >
            <option value="">Elige una unidad</option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id} translate="no">
                {unit.code}
                {unit.name ? ` · ${unit.name}` : ''}
              </option>
            ))}
          </select>
          {fieldErrors.unit && (
            <p id="duty-unit-error" className="field__error">
              {fieldErrors.unit}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="duty-start">Inicio</label>
          <input
            id="duty-start"
            name="start"
            autoComplete="off"
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            aria-invalid={fieldErrors.start ? true : undefined}
            aria-describedby={fieldErrors.start ? 'duty-start-error' : undefined}
          />
          {fieldErrors.start && (
            <p id="duty-start-error" className="field__error">
              {fieldErrors.start}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="duty-end">Fin</label>
          <input
            id="duty-end"
            name="end"
            autoComplete="off"
            type="datetime-local"
            value={end}
            min={start || undefined}
            onChange={(e) => setEnd(e.target.value)}
            aria-invalid={fieldErrors.end ? true : undefined}
            aria-describedby={fieldErrors.end ? 'duty-end-error' : undefined}
          />
          {fieldErrors.end && (
            <p id="duty-end-error" className="field__error">
              {fieldErrors.end}
            </p>
          )}
        </div>
      </div>
      <p className="field__help">
        Una unidad no puede tener dos duties que se solapen. Uno puede empezar justo cuando termina otro.
      </p>

      {error && (
        <div className="alert alert--error" role="alert">
          <p>{error.message}.</p>
          {error.conflict && (
            <p>
              Horario ocupado: <strong>{formatWindow(error.conflict.start, error.conflict.end)}</strong>. Elige otro
              horario u otra unidad.
            </p>
          )}
        </div>
      )}

      <div className="actions">
        <button type="submit" className="button button--primary" disabled={saving}>
          {saving ? 'Guardando…' : duty ? 'Guardar cambios' : 'Asignar duty'}
        </button>
        {duty && (
          <button type="button" className="button" onClick={onCancel}>
            Cancelar edición
          </button>
        )}
      </div>
    </form>
  )
}
