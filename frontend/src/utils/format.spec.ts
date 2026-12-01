// Testing
import { describe, expect, it } from 'vitest'

// Utils
import { formatDateTime, formatTime, formatWindow, fromLocalInput, toLocalInput } from '@utils/format'

// Local times (no "Z"), so the tests read the same in any time zone.
const at = (hour: number, minute = 0, day = 5) => new Date(2026, 11, day, hour, minute).toISOString()
// Intl separates "a. m." with no-break spaces: \s matches them too.
const AM = /a\.\s?m\./
const PM = /p\.\s?m\./

describe('horas siempre en formato de 12 horas (a. m. / p. m.)', () => {
  it.each([
    [0, '12:00', AM], // midnight
    [9, '9:00', AM],
    [12, '12:00', PM], // noon
    [15, '3:30', PM],
    [23, '11:00', PM],
  ])('%i h -> %s', (hour, clock, period) => {
    const text = formatTime(at(hour, hour === 15 ? 30 : 0))
    expect(text).toContain(clock)
    expect(text).toMatch(period)
  })

  it('nunca muestra horas de 24 h como 13:00–23:59', () => {
    for (let hour = 13; hour < 24; hour++) {
      expect(formatTime(at(hour))).not.toMatch(/\b(1[3-9]|2[0-3]):\d\d/)
      expect(formatDateTime(at(hour))).not.toMatch(/\b(1[3-9]|2[0-3]):\d\d/)
    }
  })

  it('formatDateTime incluye la fecha y la hora en 12 h', () => {
    const text = formatDateTime(at(15, 30))
    expect(text).toContain('2026')
    expect(text).toContain('3:30')
    expect(text).toMatch(PM)
  })

  it('formatWindow: mismo día muestra la fecha una sola vez; días distintos, las dos fechas', () => {
    const sameDay = formatWindow(at(8), at(10))
    expect(sameDay.match(/2026/g)).toHaveLength(1)
    expect(sameDay).toMatch(/8:00\s?a\.\s?m\..*10:00\s?a\.\s?m\./)

    const overnight = formatWindow(at(22), at(6, 0, 6))
    expect(overnight.match(/2026/g)).toHaveLength(2)
    expect(overnight).toMatch(/10:00\s?p\.\s?m\..*6:00\s?a\.\s?m\./)
  })
})

describe('campos datetime-local', () => {
  it('ida y vuelta: el valor del campo vuelve al mismo instante', () => {
    const iso = at(15, 30)
    expect(toLocalInput(iso)).toBe('2026-12-05T15:30') // the input's own format is always 24 h
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso)
  })
})
