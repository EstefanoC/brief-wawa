export const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
// Advanced markers need a map ID; DEMO_MAP_ID works without any Cloud setup.
export const mapId = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || 'DEMO_MAP_ID'
export const mapsEnabled = Boolean(mapsApiKey)
