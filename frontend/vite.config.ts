import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The API runs on its own port; the proxy makes it same-origin, so the backend needs no CORS.
// API_URL overrides it, e.g. when the backend runs on another PORT.
const api = process.env.API_URL ?? 'http://localhost:3000'

export default defineConfig({
  plugins: [react()],
  // Import aliases (@/…, @components/…, @pages/…) come from tsconfig.app.json's "paths".
  resolve: { tsconfigPaths: true },
  server: {
    proxy: {
      '/api': api,
      '/docs': api, // Swagger
    },
  },
})
