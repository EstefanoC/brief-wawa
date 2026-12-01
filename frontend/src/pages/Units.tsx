// React
import { useEffect, useRef, useState, type SubmitEvent } from 'react'

// API
import { api, ApiError, errorMessage } from '@/api'

// Components
import { Icon } from '@components/Icon'
import { ErrorBox, Loading } from '@components/Feedback'

// Hook
import { useTitle } from '@/useTitle'

const byCode = (a: Unit, b: Unit) => a.code.localeCompare(b.code)

/**
 * Units (vehicles): create, list, edit and delete. Editing loads the unit into the same form.
 * Deleting asks first; if the unit has duties, the API answers with a warning (how many, and that
 * their schedules will be freed) that the user must confirm before the unit and its duties go.
 */
export function Units() {
  useTitle('Unidades')
  const [units, setUnits] = useState<Unit[]>()
  const [loadError, setLoadError] = useState('')
  const [editing, setEditing] = useState<Unit | null>(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [codeError, setCodeError] = useState('')
  const [formError, setFormError] = useState('')
  const [stale, setStale] = useState(false)
  const [listError, setListError] = useState('')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    api.units.list().then(setUnits, (e: unknown) => setLoadError(errorMessage(e)))
  }, [])

  function fillForm(unit: Unit | null) {
    setEditing(unit)
    setCode(unit?.code ?? '')
    setName(unit?.name ?? '')
    setCodeError('')
    setFormError('')
    setStale(false)
  }

  function startEdit(unit: Unit) {
    fillForm(unit)
    setStatus('')
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: 'nearest' })
      document.getElementById('unit-code')?.focus()
    })
  }

  /** After a 409 UNIT_CHANGED: reload the list and the unit's current values into the form. */
  async function reloadEditing() {
    if (!editing) return
    try {
      const fresh = await api.units.list()
      setUnits(fresh)
      const current = fresh.find((u) => u.id === editing.id) ?? null
      fillForm(current)
      if (!current) setStatus(`La unidad ${editing.code} ya no existe`)
    } catch (e) {
      setFormError(errorMessage(e))
    }
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    setStatus('')
    setStale(false)
    const trimmed = code.trim()
    if (!/^[A-Za-z0-9-]{2,20}$/.test(trimmed)) {
      setCodeError('Entre 2 y 20 caracteres: letras, números o guiones')
      document.getElementById('unit-code')?.focus()
      return
    }
    setCodeError('')
    setSaving(true)
    const input = { code: trimmed, ...(name.trim() ? { name: name.trim() } : {}) }
    try {
      if (editing) {
        const unit = await api.units.update(editing.id, { ...input, version: editing.version })
        setUnits((current) => (current ?? []).map((u) => (u.id === unit.id ? unit : u)).sort(byCode))
        fillForm(null)
        setStatus(`Unidad ${unit.code} actualizada`)
      } else {
        const unit = await api.units.create(input)
        setUnits((current) => [...(current ?? []), unit].sort(byCode))
        fillForm(null)
        setStatus(`Unidad ${unit.code} creada`)
      }
    } catch (e) {
      if (e instanceof ApiError && e.errorCode === 'DUPLICATE_KEY') {
        setCodeError('Ya existe una unidad con ese código')
        document.getElementById('unit-code')?.focus()
      } else {
        setFormError(errorMessage(e))
        setStale(e instanceof ApiError && e.errorCode === 'UNIT_CHANGED')
      }
    } finally {
      setSaving(false)
    }
  }

  async function remove(unit: Unit) {
    if (!window.confirm(`¿Eliminar la unidad ${unit.code}?`)) return
    setListError('')
    setStatus('')
    try {
      await api.units.remove(unit.id)
      removed(unit, `Unidad ${unit.code} eliminada`)
    } catch (e) {
      if (!(e instanceof ApiError && e.errorCode === 'UNIT_HAS_DUTIES')) {
        setListError(errorMessage(e))
        return
      }
      // The API checked: the unit has duties. Show its warning and ask again before deleting them.
      if (!window.confirm(`${e.message}.\n\n¿Eliminar la unidad y sus duties?`)) return
      try {
        await api.units.remove(unit.id, true)
        const count = e.duties ?? 0
        removed(
          unit,
          `Unidad ${unit.code} eliminada junto con ${count} ${count === 1 ? 'duty' : 'duties'}. ` +
            'Sus horarios quedaron libres',
        )
      } catch (cascadeError) {
        setListError(errorMessage(cascadeError))
      }
    }
  }

  function removed(unit: Unit, message: string) {
    setUnits((current) => (current ?? []).filter((u) => u.id !== unit.id))
    if (editing?.id === unit.id) fillForm(null)
    setStatus(message)
  }

  const title = editing ? `Editar unidad ${editing.code}` : 'Nueva unidad'
  let submitLabel = editing ? 'Guardar cambios' : 'Crear unidad'
  if (saving) submitLabel = editing ? 'Guardando…' : 'Creando…'

  return (
    <>
      <h1>Unidades</h1>
      <div className="split split--narrow">
        <section aria-labelledby="unit-form-title">
          <h2 id="unit-form-title">{title}</h2>
          <form ref={formRef} className="stack card" onSubmit={submit} noValidate>
            <ErrorBox>
              {formError && (
                <>
                  <p>{formError}.</p>
                  {stale && (
                    <p>
                      <button type="button" className="button button--small" onClick={reloadEditing}>
                        Cargar la versión actual
                      </button>
                    </p>
                  )}
                </>
              )}
            </ErrorBox>
            <div className="field">
              <label htmlFor="unit-code">Código</label>
              <input
                id="unit-code"
                name="code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={codeError ? true : undefined}
                aria-describedby={codeError ? 'unit-code-error' : 'unit-code-help'}
              />
              {codeError ? (
                <p id="unit-code-error" className="field__error">
                  {codeError}
                </p>
              ) : (
                <p id="unit-code-help" className="field__help">
                  Por ejemplo BUS-01. Se guarda en mayúsculas.
                </p>
              )}
            </div>
            <div className="field">
              <label htmlFor="unit-name">Descripción (opcional)</label>
              <input
                id="unit-name"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="actions">
              <button type="submit" className="button button--primary" disabled={saving}>
                {submitLabel}
              </button>
              {editing && (
                <button type="button" className="button" onClick={() => fillForm(null)} disabled={saving}>
                  Cancelar edición
                </button>
              )}
            </div>
          </form>
        </section>

        <section aria-labelledby="unit-list">
          <h2 id="unit-list">Listado</h2>
          <output className="success">{status}</output>
          <ErrorBox>{listError}</ErrorBox>
          <ErrorBox>{loadError}</ErrorBox>
          {!units && !loadError && <Loading what="unidades" />}
          {units?.length === 0 && <p className="empty">Todavía no hay unidades.</p>}
          {units && units.length > 0 && (
            <ul className="unit-list">
              {units.map((unit) => (
                <li key={unit.id} className={editing?.id === unit.id ? 'is-editing' : undefined}>
                  <span className="unit-list__info">
                    <strong translate="no">{unit.code}</strong>
                    {unit.name && <span className="muted"> · {unit.name}</span>}
                    {editing?.id === unit.id && <span className="tag">Editando</span>}
                  </span>
                  <span className="unit-list__actions">
                    <button
                      type="button"
                      className="button button--icon"
                      onClick={() => startEdit(unit)}
                      aria-label={`Editar unidad ${unit.code}`}
                      title="Editar"
                    >
                      <Icon name="edit" />
                    </button>
                    <button
                      type="button"
                      className="button button--icon button--danger-text"
                      onClick={() => remove(unit)}
                      aria-label={`Eliminar unidad ${unit.code}`}
                      title="Eliminar"
                    >
                      <Icon name="trash" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
