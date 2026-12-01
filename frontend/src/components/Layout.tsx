// React
import { NavLink, Outlet } from 'react-router'

// Components
import { TransitLines } from '@components/TransitLines'

export function Layout() {
  return (
    <>
      <TransitLines />
      <a className="skip-link" href="#main">
        Saltar al contenido
      </a>
      <header className="topbar">
        <div className="container topbar__inner">
          <NavLink to="/" className="brand" translate="no">
            WAWA <span>EstefanoC</span>
          </NavLink>
          <nav aria-label="Principal">
            <ul className="nav">
              <li>
                <NavLink to="/" end>
                  Rutas
                </NavLink>
              </li>
              <li>
                <NavLink to="/units">Unidades</NavLink>
              </li>
              <li>
                <a href="/docs" target="_blank" rel="noreferrer">
                  API<span className="visually-hidden"> (documentación Swagger, abre en otra pestaña)</span>
                </a>
              </li>
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" className="container" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container footer__inner">
          <a href="https://github.com/EstefanoC" target="_blank" rel="noopener noreferrer" translate="no">
            Creado por EstefanoC<span className="visually-hidden"> (perfil de GitHub, abre en otra pestaña)</span>
          </a>
        </div>
      </footer>
    </>
  )
}
