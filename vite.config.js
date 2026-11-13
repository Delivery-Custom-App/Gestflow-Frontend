import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'url'
import path from 'path'
import { conCsp } from './scripts/cspHtml.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// En Docker, el proxy corre dentro del contenedor frontend: usar nombre del servicio (p. ej. backend:8000).
// En el host, localhost:8000. Override: VITE_DEV_PROXY_TARGET.
const devProxyTarget =
  process.env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:8000'

/**
 * SEC: CSP compensatoria mientras no hay ADR de cookies HttpOnly (ver
 * docs/seguridad/TAREAS_SECURITY_2026-09-16.md). Corta el vector de XSS más
 * común: script externo/inyectado. No reemplaza sanitizar inputs.
 *
 * Solo en build (`apply: 'build'`): el dev server de Vite inyecta sus propios
 * <script type="module"> inline para HMR/React Fast Refresh en cada carga de
 * index.html — con esta CSP activa en dev, esos scripts quedarían bloqueados
 * y el dev server no arranca. En build no hay HMR, así que es seguro.
 *
 * Limitaciones de <meta> (spec): frame-ancestors, report-uri y sandbox se
 * ignoran acá — frame-ancestors va como cabecera en nginx/security-headers.conf
 * (auditoría S-06).
 *
 * style-src: 'unsafe-inline' porque React/Tailwind/framer-motion escriben el
 * atributo style inline en runtime — no hay forma barata de evitarlo sin
 * refactor grande; el riesgo real está en script-src, no acá.
 * img-src: data: por los avatares (se suben como data URL en
 * ConfiguracionPage) + los tiles de OpenStreetMap del mapa de sucursales.
 */
function cspPlugin() {
  return {
    name: 'csp-meta-tag',
    apply: 'build',
    transformIndexHtml: {
      // 'post': las huellas se sacan del HTML tal como queda en dist/.
      order: 'post',
      handler: (html) => conCsp(html),
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), cspPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    cssMinify: true,
    minify: 'terser',
  },
  server: {
    // Solo este equipo por defecto (auditoría S-12). Para probar desde una tablet de la red,
    // o dentro de Docker: VITE_DEV_HOST=0.0.0.0 npm run dev
    host: process.env.VITE_DEV_HOST || 'localhost',
    port: 5173,
    strictPort: true,
    watch: {
      usePolling: process.env.CHOKIDAR_USEPOLLING === 'true',
    },
    proxy: {
      '/api': {
        target: devProxyTarget,
        changeOrigin: true,
      },
      // Backend V2 expone /health fuera de /api
      '/health': {
        target: devProxyTarget,
        changeOrigin: true,
      },
    },
  },
})
