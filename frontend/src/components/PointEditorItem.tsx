// Components
import { Icon } from '@components/Icon'

// Utils
import type { PointDraft } from '@utils/route-draft'

// Config
import { mapsEnabled } from '@/config'

type Props = {
  point: PointDraft
  index: number
  total: number
  pending: boolean // the point the next map click will place
  errors: { lat?: string; lng?: string }
  onChange: (field: keyof PointDraft, value: string) => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}

// One editable point of the route form: name, coordinates and ↑ / ↓ / ✕ buttons.
// `data-move` lets the form put the focus back on the same arrow after a move.
export function PointEditorItem({ point, index, total, pending, errors, onChange, onMove, onRemove }: Readonly<Props>) {
  const n = index + 1
  return (
    <li className={pending ? 'point-editor__item point-editor__item--pending' : 'point-editor__item'}>
      <span className="badge" aria-hidden="true">
        {n}
      </span>
      <div className="point-editor__fields">
        <div className="field field--wide">
          <label htmlFor={`p${index}-name`}>Nombre del punto {n} (opcional)</label>
          <input
            id={`p${index}-name`}
            name={`points.${index}.name`}
            value={point.name}
            onChange={(e) => onChange('name', e.target.value)}
            autoComplete="off"
          />
        </div>
        {(['lat', 'lng'] as const).map((axis) => (
          <div className="field" key={axis}>
            <label htmlFor={`p${index}-${axis}`}>{axis === 'lat' ? 'Latitud' : 'Longitud'}</label>
            <input
              id={`p${index}-${axis}`}
              name={`points.${index}.${axis}`}
              value={point[axis]}
              onChange={(e) => onChange(axis, e.target.value)}
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={errors[axis] ? true : undefined}
              aria-describedby={errors[axis] ? `p${index}-${axis}-error` : undefined}
            />
            {errors[axis] && (
              <p id={`p${index}-${axis}-error`} className="field__error">
                {errors[axis]}
              </p>
            )}
          </div>
        ))}
        {pending && (
          <p className="field__help field--wide">
            {mapsEnabled
              ? 'Sin ubicar: haz clic en el mapa o escribe sus coordenadas.'
              : 'Sin ubicar: escribe sus coordenadas.'}
          </p>
        )}
      </div>
      <div className="point-editor__actions">
        <button
          type="button"
          className="button button--icon"
          data-move="-1"
          onClick={() => onMove(-1)}
          disabled={index === 0}
          aria-label={`Subir punto ${n}`}
        >
          <Icon name="up" />
        </button>
        <button
          type="button"
          className="button button--icon"
          data-move="1"
          onClick={() => onMove(1)}
          disabled={index === total - 1}
          aria-label={`Bajar punto ${n}`}
        >
          <Icon name="down" />
        </button>
        <button
          type="button"
          className="button button--icon button--danger-text"
          onClick={onRemove}
          aria-label={`Quitar punto ${n}`}
        >
          <Icon name="close" />
        </button>
      </div>
    </li>
  )
}
