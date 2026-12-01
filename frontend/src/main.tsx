// React
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'

// Components
import { Layout } from '@components/Layout'

// Pages
import { Units } from '@pages/Units'
import { NotFound } from '@pages/NotFound'
import { RouteForm } from '@pages/RouteForm'
import { RoutesList } from '@pages/RoutesList'
import { RouteDetail } from '@pages/RouteDetail'

// Styles
import '@/index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<RoutesList />} />
          <Route path="routes/new" element={<RouteForm />} />
          <Route path="routes/:id" element={<RouteDetail />} />
          <Route path="routes/:id/edit" element={<RouteForm />} />
          <Route path="units" element={<Units />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
