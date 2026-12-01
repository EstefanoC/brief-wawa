// Dates and times shown in the UI. Times always use the 12-hour clock with a. m. / p. m.: Spanish
// defaults to 24 h ("15:30"), while the native date-time inputs follow the user's system and
// usually show a. m. / p. m. One clock everywhere avoids reading the same hour two ways.

const LOCALE = 'es'
const H12 = { hour12: true } as const

const dateTime = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short', ...H12 })
const timeOnly = new Intl.DateTimeFormat(LOCALE, { timeStyle: 'short', ...H12 })

/** "5 dic 2026, 3:30 p. m." */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso))
}

/** "3:30 p. m." */
export function formatTime(iso: string): string {
  return timeOnly.format(new Date(iso))
}

/** "5 dic 2026, 8:00 a. m. – 10:00 a. m.", or both full dates when the window spans days. */
export function formatWindow(startIso: string, endIso: string): string {
  const start = new Date(startIso)
  const end = new Date(endIso)
  const sameDay = start.toDateString() === end.toDateString()
  return `${formatDateTime(startIso)} – ${sameDay ? timeOnly.format(end) : dateTime.format(end)}`
}

/** ISO instant -> value for <input type="datetime-local"> in the user's time zone. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** <input type="datetime-local"> value (local time) -> ISO instant with offset, as the API requires. */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString()
}

export function formatCoord(value: number): string {
  return value.toFixed(5)
}
