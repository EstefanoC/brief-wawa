// React
import { Link } from 'react-router'

// Hook
import { useTitle } from '@/useTitle'

export function NotFound() {
  useTitle('Página no encontrada')
  return (
    <>
      <h1>Página no encontrada</h1>
      <p>
        <Link to="/">Ir a las rutas</Link>
      </p>
    </>
  )
}
