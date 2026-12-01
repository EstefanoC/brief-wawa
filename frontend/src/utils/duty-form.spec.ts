// Testing
import { describe, expect, it } from 'vitest'

// Utils
import { hasDutyErrors, validateDuty } from '@utils/duty-form'

describe('validateDuty', () => {
  it('un duty completo y en orden no tiene errores', () => {
    expect(hasDutyErrors(validateDuty('u1', '2026-12-05T08:00', '2026-12-05T10:00'))).toBe(false)
  })

  it('campos vacíos', () => {
    expect(validateDuty('', '', '')).toEqual({
      unit: 'Elige una unidad',
      start: 'Indica la hora de inicio',
      end: 'Indica la hora de fin',
    })
  })

  it('el fin debe ser posterior al inicio (igual o anterior es error)', () => {
    const message = 'La hora de fin debe ser posterior a la de inicio'
    expect(validateDuty('u1', '2026-12-05T10:00', '2026-12-05T10:00').end).toBe(message)
    expect(validateDuty('u1', '2026-12-05T10:00', '2026-12-05T09:59').end).toBe(message)
    expect(validateDuty('u1', '2026-12-05T23:00', '2026-12-06T01:00').end).toBeUndefined() // overnight
  })
})
