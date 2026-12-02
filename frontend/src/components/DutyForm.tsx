// React
import { Link } from 'react-router'
import { useState, type RefObject, type SubmitEvent } from 'react'

// API
import { api, ApiError, errorMessage } from '@/api'

// Utils
import { formatWindow, fromLocalInput, toLocalInput } from '@utils/format'
import { hasDutyErrors, validateDuty, type DutyFieldErrors } from '@utils/duty-form'

type Props = {
  formRef: RefObject<HTMLFormElement | null>
  routeId: string
  units: Unit[]
  duty: Duty | null // null = assign a new one
  onCancel: () => void
  onSaved: (message: string) => Promise<void>
  onConflict: (conflict: DutyConflict | null) => void
}

// Assign a duty (unit + window) to the route, or edit one. The parent remounts it per duty (key).
// A 409 DUTY_OVERLAP explains the busy window and tells the parent which row to highlight.
export function DutyForm({ formRef, routeId, units, duty, onCancel, onSaved, onConflict }: Readonly<Props>) {
  const [unitId, setUnitId] = useState(duty?.unit.id ?? '')
  const [start, setStart] = useState(duty ? toLocalInput(duty.start) : '')
  const [end, setEnd] = useState(duty ? toLocalInput(duty.end) : '')
  const [fieldErrors, setFieldErrors] = useState<DutyFieldErrors>({})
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
    const found = validateDuty(unitId, start, end)
    setFieldErrors(found)
    if (hasDutyErrors(found)) {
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
  let submitLabel = duty ? 'Guardar cambios' : 'Asignar duty'
  if (saving) submitLabel = 'Guardando…'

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
            <>
              {/* Its own line: the time already ends in "p. m.", so a sentence period would double it. */}
              <p>
                Horario ocupado: <strong>{formatWindow(error.conflict.start, error.conflict.end)}</strong>
              </p>
              <p>Elige otro horario u otra unidad.</p>
            </>
          )}
        </div>
      )}

      <div className="actions">
        <button type="submit" className="button button--primary" disabled={saving}>
          {submitLabel}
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
