// Duty form checks, run before calling the API so errors show next to each field.
// Values are <input type="datetime-local"> strings ("2026-12-05T08:00"), which sort as dates.

export type DutyFieldErrors = { unit?: string; start?: string; end?: string }

export function validateDuty(unitId: string, start: string, end: string): DutyFieldErrors {
  const errors: DutyFieldErrors = {}
  if (!unitId) errors.unit = 'Elige una unidad'
  if (!start) errors.start = 'Indica la hora de inicio'
  if (!end) errors.end = 'Indica la hora de fin'
  else if (start && end <= start) errors.end = 'La hora de fin debe ser posterior a la de inicio'
  return errors
}

export function hasDutyErrors(errors: DutyFieldErrors): boolean {
  return Boolean(errors.unit || errors.start || errors.end)
}
