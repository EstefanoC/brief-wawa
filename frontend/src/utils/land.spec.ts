// Node
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'

// Testing
import { afterEach, describe, expect, it, vi } from 'vitest'

// Utils
import { createLandIndex, loadLand, type LandPolygon } from '@utils/land'

// The real data the app downloads. Fixture coordinates below are approximate test inputs only.
const polygons: LandPolygon[] = JSON.parse(
  readFileSync(new URL('../../public/data/land.json', import.meta.url), 'utf8'),
)
const land = createLandIndex(polygons)
const at = (lat: number, lng: number) => ({ lat, lng })

describe('isOnLand con los datos reales', () => {
  it.each([
    ['Quito', at(-0.18, -78.47)],
    ['Madrid', at(40.42, -3.7)],
    ['Amazonía (Manaos)', at(-3.12, -60.02)],
    ['Mongolia (Ulán Bator)', at(47.92, 106.92)],
    ['Australia central', at(-23.7, 133.88)],
    ['Antártida', at(-80, 0)],
  ])('acepta tierra firme: %s', (_, point) => {
    expect(land.isOnLand(point)).toBe(true)
  })

  it.each([
    ['Pacífico', at(0, -140)],
    ['Atlántico Norte', at(30, -40)],
    ['Índico', at(-30, 80)],
    ['Mediterráneo', at(35, 18)],
    ['a ~50 km de la costa de Ecuador', at(-2.2, -81.45)],
  ])('rechaza mar: %s', (_, point) => {
    expect(land.isOnLand(point)).toBe(false)
  })

  it.each([
    ['puerto de Valparaíso', at(-33.04, -71.63)],
    ['puerto de Barcelona', at(41.37, 2.18)],
    ['Callao', at(-12.05, -77.15)],
    ['Ópera de Sídney', at(-33.857, 151.215)],
    ['Lisboa, orilla del Tajo', at(38.7, -9.17)],
    ['Ciudad de Panamá', at(8.95, -79.53)],
    ['malecón de Guayaquil', at(-2.19, -79.88)],
    ['Suva, Fiyi (cerca de la línea de cambio de fecha)', at(-18.14, 178.44)],
    ['Palma de Mallorca (isla)', at(39.57, 2.65)],
  ])('no rechaza paradas reales en la costa: %s', (_, point) => {
    expect(land.isOnLand(point)).toBe(true)
  })
})

describe('isOnLand con polígonos de prueba', () => {
  // A 10°×10° square with a 2°×2° hole in the middle (like a big lake).
  const square = [0, 0, 10, 0, 10, 10, 0, 10, 0, 0]
  const hole = [4, 4, 6, 4, 6, 6, 4, 6, 4, 4]
  const exact = createLandIndex([[square, hole]], 0)

  it('dentro del contorno es tierra; dentro de un hueco no', () => {
    expect(exact.isOnLand(at(2, 2))).toBe(true)
    expect(exact.isOnLand(at(5, 5))).toBe(false)
    expect(exact.isOnLand(at(-1, 5))).toBe(false)
  })

  it('el margen de costa acepta puntos cercanos y rechaza los lejanos', () => {
    const tolerant = createLandIndex([[square]], 2)
    expect(tolerant.isOnLand(at(5, 10.01))).toBe(true) // ~1.1 km east of the edge
    expect(tolerant.isOnLand(at(5, 10.05))).toBe(false) // ~5.5 km east
  })
})

describe('loadLand', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('si el archivo no carga, devuelve null (el clic no se bloquea) y reintenta la próxima vez', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await loadLand()).toBeNull()
    expect(await loadLand()).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('rendimiento', () => {
  it('indexa el mundo y comprueba un clic muy por debajo de lo que se nota (<16 ms)', () => {
    const raw = readFileSync(new URL('../../public/data/land.json', import.meta.url), 'utf8')
    const t0 = performance.now()
    const index = createLandIndex(JSON.parse(raw))
    const indexMs = performance.now() - t0

    // Random clicks all over the world, plus coastal ones (the slow path: distance to the coast).
    const N = 5000
    const points = Array.from({ length: N }, (_, i) =>
      i % 2
        ? at(Math.random() * 160 - 80, Math.random() * 360 - 180)
        : at(-33.04 + Math.random(), -71.63 + Math.random()),
    )
    let worst = 0
    const t1 = performance.now()
    for (const p of points) {
      const s = performance.now()
      index.isOnLand(p)
      worst = Math.max(worst, performance.now() - s)
    }
    const avg = (performance.now() - t1) / N

    console.info(
      `land.json: ${(raw.length / 1024).toFixed(0)} KB · parse+índice ${indexMs.toFixed(0)} ms · ` +
        `clic promedio ${avg.toFixed(3)} ms · peor ${worst.toFixed(2)} ms`,
    )
    expect(indexMs).toBeLessThan(1000)
    expect(avg).toBeLessThan(1)
    expect(worst).toBeLessThan(16) // one frame at 60 fps
  })
})
