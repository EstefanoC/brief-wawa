// @vitest-environment jsdom
// Testing
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

// API
import { api, ApiError } from '@/api'

// Components
import { DutiesSection } from '@components/DutiesSection'

// How the UI handles the overlap rule: it never sends an invalid window, explains a 409 and
// highlights the duty it clashed with, and sends one request per submit. The API is mocked.
vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>()
  return {
    ...actual,
    api: { ...actual.api, duties: { create: vi.fn(), update: vi.fn(), remove: vi.fn(), listByRoute: vi.fn() } },
  }
})
const create = vi.mocked(api.duties.create)

const route: Route = { id: 'r1', name: 'Ruta Norte', points: [], version: 0, createdAt: '', updatedAt: '' }
const bus: Unit = { id: 'u1', code: 'BUS-01', version: 0 }
const existing: Duty = {
  id: 'd1',
  routeId: 'r1',
  unit: bus,
  start: '2026-12-05T13:00:00.000Z',
  end: '2026-12-05T15:00:00.000Z',
}
const overlap = (withConflict = true) =>
  new ApiError(409, {
    errorCode: 'DUTY_OVERLAP',
    message: 'La unidad BUS-01 ya tiene un duty que se solapa con ese horario',
    ...(withConflict ? { conflict: { dutyId: 'd1', start: existing.start, end: existing.end } } : {}),
  })

function renderSection(reload = vi.fn(async () => {})) {
  const view = render(<DutiesSection route={route} duties={[existing]} units={[bus]} reload={reload} />)
  return { ...view, reload }
}
// Fills the form inside `root` (the page, or one of two sections rendered side by side). Fields are
// found inside `root`, not by label: two sections in one document repeat the same ids.
function fill(root: HTMLElement, start: string, end: string) {
  const field = (id: string) => root.querySelector(`#${id}`) as HTMLElement
  fireEvent.change(field('duty-unit'), { target: { value: 'u1' } })
  fireEvent.change(field('duty-start'), { target: { value: start } })
  fireEvent.change(field('duty-end'), { target: { value: end } })
}
const submit = (root: HTMLElement) =>
  fireEvent.click(within(root).getByRole('button', { name: /Asignar duty|Guardando/ }))

// Braces matter: a value returned from beforeEach is run by Vitest as a teardown function.
beforeEach(() => {
  create.mockReset()
})
afterEach(() => cleanup())

describe('Formulario de duties ante la regla de solapamiento', () => {
  it('fin igual o anterior al inicio: error junto al campo y no se llama a la API', () => {
    renderSection()
    const page = document.body
    fill(page, '2026-12-05T10:00', '2026-12-05T10:00')
    submit(page)
    expect(screen.getByText('La hora de fin debe ser posterior a la de inicio')).toBeTruthy()
    expect(screen.getByLabelText('Fin').getAttribute('aria-invalid')).toBe('true')
    expect(create).not.toHaveBeenCalled()
  })

  it('409 DUTY_OVERLAP: explica el horario ocupado, recarga la lista y marca la fila del duty con el que choca', async () => {
    create.mockImplementation(async () => {
      throw overlap()
    })
    const { reload } = renderSection()
    const page = document.body
    fill(page, '2026-12-05T09:00', '2026-12-05T11:00')
    submit(page)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('La unidad BUS-01 ya tiene un duty que se solapa con ese horario')
    expect(alert.textContent).toContain('Horario ocupado')
    const row = screen.getByText('BUS-01', { selector: 'td strong' }).closest('tr')
    expect(row?.className).toBe('is-conflict')
    expect(within(row as HTMLElement).getByText('Se solapa')).toBeTruthy()
    // The clashing duty may have just been created elsewhere: the list reloads to show it.
    expect(reload).toHaveBeenCalledTimes(1)
    // What the user typed stays in the form.
    expect((page.querySelector('#duty-start') as HTMLInputElement).value).toBe('2026-12-05T09:00')
  })

  it('409 de la segunda barrera (sin detalle del conflicto): se explica igual, sin marcar filas', async () => {
    create.mockImplementation(async () => {
      throw overlap(false)
    })
    renderSection()
    const page = document.body
    fill(page, '2026-12-05T13:00', '2026-12-05T14:00')
    submit(page)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('se solapa con ese horario')
    expect(alert.textContent).not.toContain('Horario ocupado')
    expect(document.querySelector('tr.is-conflict')).toBeNull()
  })

  it('doble clic: una sola solicitud, con el botón desactivado mientras guarda', () => {
    create.mockReturnValue(new Promise(() => {})) // never resolves: stays "saving"
    renderSection()
    const page = document.body
    fill(page, '2026-12-05T16:00', '2026-12-05T17:00')
    submit(page)
    submit(page)
    expect(create).toHaveBeenCalledTimes(1)
    const button = screen.getByRole('button', { name: 'Guardando…' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
  })

  it('envía el horario como instante con zona horaria y, si se crea, recarga la lista', async () => {
    create.mockResolvedValue({
      ...existing,
      id: 'd2',
      start: '2026-12-05T16:00:00.000Z',
      end: '2026-12-05T17:00:00.000Z',
    })
    const { reload } = renderSection()
    const page = document.body
    fill(page, '2026-12-05T16:00', '2026-12-05T17:00')
    submit(page)

    await vi.waitFor(() => expect(reload).toHaveBeenCalled())
    const body = create.mock.calls[0][0]
    expect(body).toMatchObject({ routeId: 'r1', unitId: 'u1' })
    expect(body.start).toBe(new Date('2026-12-05T16:00').toISOString()) // local time -> UTC instant
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })
})

describe('Dos pantallas asignan el mismo horario a la vez', () => {
  it('una muestra éxito y la otra el conflicto (la API decide, como con la reserva atómica)', async () => {
    // Fake API with the same contract: the first request takes the slot, the second gets 409.
    let taken = false
    create.mockImplementation(async (input) => {
      await Promise.resolve()
      if (taken) throw overlap()
      taken = true
      return { ...existing, id: 'd2', start: input.start, end: input.end }
    })
    const reloadA = vi.fn(async () => {})
    const reloadB = vi.fn(async () => {})
    const a = render(<DutiesSection route={route} duties={[existing]} units={[bus]} reload={reloadA} />)
    const b = render(<DutiesSection route={route} duties={[existing]} units={[bus]} reload={reloadB} />)
    const screenA = a.container
    const screenB = b.container
    fill(screenA, '2026-12-05T16:00', '2026-12-05T17:00')
    fill(screenB, '2026-12-05T16:00', '2026-12-05T17:00')

    submit(screenA)
    submit(screenB) // same moment, before A's answer arrives

    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(reloadA).toHaveBeenCalled())
    expect(await within(screenB).findByRole('alert')).toBeTruthy()
    expect(within(screenA).queryByRole('alert')).toBeNull()
    // The losing screen reloads too, so the winner's duty appears in its table.
    await vi.waitFor(() => expect(reloadB).toHaveBeenCalled())
  })
})
