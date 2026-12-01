// React
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

// API
import { api, ApiError, errorMessage } from '@/api'

// Components
import { RouteMap } from '@components/RouteMap'
import { ErrorBox, Loading } from '@components/Feedback'
import { DutiesSection } from '@components/DutiesSection'

// Hook
import { useTitle } from '@/useTitle'

// Utils
import { formatCoord } from '@utils/format'

// Route detail: its points on the map and as a text list (the map isn't screen-reader friendly),
// plus the duties assigned to it.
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
