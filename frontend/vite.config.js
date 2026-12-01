import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const backend = process.env.RUMBO_BACKEND || 'http://localhost:8083'
const proxy = Object.fromEntries(
  ['/api', '/accounts', '/media', '/corex-admin', '/static', '/terminos', '/privacidad', '/arrepentimiento', '/baja', '/borrar-cuenta'].map((p) => [p, { target: backend, changeOrigin: false }]),
)

export default defineConfig({
  base: '/app/',
  plugins: [react()],
  server: { port: 5173, host: true, proxy },
  build: {
    outDir: '../backend/pwa_dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 800,
  },
})
