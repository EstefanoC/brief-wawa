// React
import { useRef, useState } from 'react'

// API
import { api, errorMessage } from '@/api'

// Components
import { DutyForm } from '@components/DutyForm'
import { ErrorBox } from '@components/Feedback'

// Utils
import { formatWindow } from '@utils/format'

type Props = { route: Route; duties: Duty[]; units: Unit[]; reload: () => Promise<void> }

// The route's duties: the assign/edit form, then the table. The duty a rejected request overlapped
// with is highlighted (conflict visualization).
export function DutiesSection({ route, duties, units, reload }: Readonly<Props>) {
  const [editing, setEditing] = useState<Duty | null>(null)
  const [listError, setListError] = useState('')
  const [status, setStatus] = useState('')
  const [conflict, setConflict] = useState<DutyConflict | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  function stopEditing() {
    setEditing(null)
    setConflict(null)
  }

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
    stopEditing()
    await reload()
    setStatus(message)
  }

  // On a 409 the clashing duty may have just been created elsewhere (another tab or person):
  // reload so it shows up in the table and can be highlighted. The form keeps what was typed.
  function conflicted(found: DutyConflict | null) {
    setConflict(found)
    if (found) void reload().catch(() => {})
  }

  // Conflict wins over "editing" when both apply to the same row.
  function rowClass(duty: Duty): string | undefined {
    if (conflict?.dutyId === duty.id) return 'is-conflict'
    if (editing?.id === duty.id) return 'is-editing'
    return undefined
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
        onCancel={stopEditing}
        onSaved={saved}
        onConflict={conflicted}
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
              {duties.map((duty) => (
                <tr key={duty.id} className={rowClass(duty)}>
                  <td>
                    <strong translate="no">{duty.unit.code}</strong>
                    {duty.unit.name && <span className="muted small"> {duty.unit.name}</span>}
                    {conflict?.dutyId === duty.id && <span className="tag tag--conflict">Se solapa</span>}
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
