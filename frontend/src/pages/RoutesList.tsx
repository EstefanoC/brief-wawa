// React
import { Link } from 'react-router'
import { useEffect, useState } from 'react'

// API
import { api, errorMessage } from '@/api'

// Components
import { ErrorBox, Loading } from '@components/Feedback'

// Hook
import { useTitle } from '@/useTitle'

// Utils
import { formatDateTime } from '@utils/format'

export function RoutesList() {
  useTitle('Rutas')
  const [routes, setRoutes] = useState<Route[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    api.routes.list().then(setRoutes, (e: unknown) => setError(errorMessage(e)))
  }, [])

  return (
    <>
      <div className="page-head">
        <h1>Rutas</h1>
        <Link to="/routes/new" className="button button--primary">
          Nueva ruta
        </Link>
      </div>

      <ErrorBox>{error}</ErrorBox>
      {!routes && !error && <Loading what="rutas" />}

      {routes?.length === 0 && (
        <div className="empty">
          <p>Todavía no hay rutas.</p>
          <p className="muted">Crea la primera con «Nueva ruta»: un nombre y al menos dos puntos.</p>
        </div>
      )}

      {routes && routes.length > 0 && (
        <ul className="card-list">
          {routes.map((route) => (
            <li key={route.id} className="card card--link">
              <h2 className="card__title">
                <Link to={`/routes/${route.id}`}>{route.name}</Link>
              </h2>
              <p className="muted">
                {route.points.length} puntos · {route.points[0]?.name ?? 'Inicio'} →{' '}
                {route.points.at(-1)?.name ?? 'Fin'}
              </p>
              <p className="muted small">Actualizada {formatDateTime(route.updatedAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
