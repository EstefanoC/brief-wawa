// Testing
import { describe, expect, it } from 'vitest'

// Utils
import {
  hasErrors,
  isUnplaced,
  parsePoint,
  snapshot,
  toDrafts,
  toRouteInput,
  validateRoute,
  type PointDraft,
} from '@utils/route-draft'

const draft = (lat: string, lng: string, name = ''): PointDraft => ({ name, lat, lng })

describe('isUnplaced y parsePoint', () => {
  it('un punto sin coordenadas está sin ubicar y el mapa no lo dibuja', () => {
    expect(isUnplaced(draft('', ''))).toBe(true)
    expect(isUnplaced(draft(' ', '  '))).toBe(true)
    expect(isUnplaced(draft('1', ''))).toBe(false)
    expect(parsePoint(draft('', ''))).toBeNull()
  })

  it('convierte coordenadas válidas y descarta las inválidas o a medio escribir', () => {
    expect(parsePoint(draft('-0.18', '-78.47', ' Quito '))).toEqual({ name: 'Quito', lat: -0.18, lng: -78.47 })
    expect(parsePoint(draft('-0.', '1'))).toEqual({ name: undefined, lat: -0, lng: 1 })
    expect(parsePoint(draft('91', '0'))).toBeNull()
    expect(parsePoint(draft('0', '-180.5'))).toBeNull()
    expect(parsePoint(draft('abc', '0'))).toBeNull()
  })
})

describe('validateRoute (mismos mensajes que la API)', () => {
  it('una ruta válida no tiene errores', () => {
    expect(hasErrors(validateRoute('Ruta', [draft('0', '0'), draft('90', '180')]))).toBe(false)
  })

  it('nombre vacío, menos de 2 o más de 100 puntos', () => {
    expect(validateRoute('  ', [draft('0', '0'), draft('1', '1')]).name).toBe('Escribe un nombre para la ruta')
    expect(validateRoute('R', [draft('0', '0')]).points).toBe('Una ruta necesita al menos 2 puntos')
    expect(
      validateRoute(
        'R',
        Array.from({ length: 101 }, () => draft('0', '0')),
      ).points,
    ).toBe('Una ruta admite como máximo 100 puntos')
  })

  it('errores por punto: faltante o fuera de rango, solo en los puntos con problemas', () => {
    const errors = validateRoute('R', [draft('0', '0'), draft('', '200')])
    expect(errors.byPoint).toEqual({
      1: { lat: 'Falta la latitud', lng: 'Debe ser un número entre -180 y 180' },
    })
    expect(validateRoute('R', [draft('-91', ''), draft('0', '0')]).byPoint[0]).toEqual({
      lat: 'Debe ser un número entre -90 y 90',
      lng: 'Falta la longitud',
    })
  })
})

describe('conversiones', () => {
  it('ida y vuelta entre la API y el formulario', () => {
    const points = [
      { name: 'A', lat: 1.5, lng: -2 },
      { lat: 0, lng: 0 },
    ]
    const drafts = toDrafts(points)
    expect(drafts).toEqual([draft('1.5', '-2', 'A'), draft('0', '0')])
    expect(toRouteInput('  Ruta  ', drafts)).toEqual({ name: 'Ruta', points })
  })

  it('snapshot cambia solo si cambia el contenido', () => {
    const a = snapshot('R', [draft('1', '1')])
    expect(snapshot('R', [draft('1', '1')])).toBe(a)
    expect(snapshot('R', [draft('1', '2')])).not.toBe(a)
  })
})
