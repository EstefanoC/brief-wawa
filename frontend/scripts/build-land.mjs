// Builds public/data/land.json: the world's land polygons, used to reject map clicks on the sea.
//
// Source: Natural Earth 1:50m land, v5.1.2 (public domain, https://www.naturalearthdata.com).
// Run from frontend/: `node scripts/build-land.mjs`. Only needed to regenerate the file.
//
// Output: an array of polygons; each polygon is an array of rings (the first is the outline, the
// rest are holes); each ring is a flat [lng, lat, lng, lat, …] list rounded to 3 decimals
// (~110 m), finer than the 1:50m source itself, which is only accurate to a few hundred metres.
import { mkdirSync, writeFileSync } from 'node:fs'

const SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_land.geojson'

const geojson = await fetch(SOURCE).then((r) => {
  if (!r.ok) throw new Error(`Download failed: ${r.status}`)
  return r.json()
})

const round = (n) => Math.round(n * 1000) / 1000
const polygons = []
for (const { geometry } of geojson.features) {
  const list = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  for (const rings of list) {
    polygons.push(rings.map((ring) => ring.flatMap(([lng, lat]) => [round(lng), round(lat)])))
  }
}

mkdirSync('public/data', { recursive: true })
const json = JSON.stringify(polygons)
writeFileSync('public/data/land.json', json)
console.log(`${polygons.length} polygons, ${(json.length / 1024).toFixed(0)} KB -> public/data/land.json`)
