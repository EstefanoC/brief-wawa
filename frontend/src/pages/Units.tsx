// React
import { useEffect, useState, type FormEvent } from 'react'

// API
import { api, errorMessage } from '@/api'

// Components
import { ErrorBox, Loading } from '@components/Feedback'

// Hook
import { useTitle } from '@/useTitle'

/** Units (vehicles). The brief doesn't ask to manage them, but a duty needs one: create and list only. */
export function Units() {
  useTitle('Unidades')
  const [units, setUnits] = useState<Unit[]>()
  const [loadError, setLoadError] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [codeError, setCodeError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState('')

  useEffect(() => {
    api.units.list().then(setUnits, (e: unknown) => setLoadError(errorMessage(e)))
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFormError('')
    setCreated('')
    const trimmed = code.trim()
    if (!/^[A-Za-z0-9-]{2,20}$/.test(trimmed)) {
      setCodeError('Entre 2 y 20 caracteres: letras, números o guiones')
      document.getElementById('unit-code')?.focus()
      return
    }
    setCodeError('')
    setSaving(true)
    try {
      const unit = await api.units.create({ code: trimmed, ...(name.trim() ? { name: name.trim() } : {}) })
      setUnits((current) => [...(current ?? []), unit].sort((a, b) => a.code.localeCompare(b.code)))
      setCode('')
      setName('')
      setCreated(`Unidad ${unit.code} creada`)
    } catch (e) {
      setFormError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <h1>Unidades</h1>
      <div className="split split--narrow">
        <section aria-labelledby="new-unit">
          <h2 id="new-unit">Nueva unidad</h2>
          <form className="stack card" onSubmit={submit} noValidate>
            <ErrorBox>{formError}</ErrorBox>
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
                {saving ? 'Creando…' : 'Crear unidad'}
              </button>
            </div>
            <p className="success" role="status">
              {created}
            </p>
          </form>
        </section>

        <section aria-labelledby="unit-list">
          <h2 id="unit-list">Listado</h2>
          <ErrorBox>{loadError}</ErrorBox>
          {!units && !loadError && <Loading what="unidades" />}
          {units?.length === 0 && <p className="empty">Todavía no hay unidades.</p>}
          {units && units.length > 0 && (
            <ul className="unit-list">
              {units.map((unit) => (
                <li key={unit.id}>
                  <strong translate="no">{unit.code}</strong>
                  {unit.name && <span className="muted"> · {unit.name}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
