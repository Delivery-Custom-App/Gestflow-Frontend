import { createHash } from 'node:crypto'

/**
 * Huellas sha256 de los <script> inline del HTML (el anti-flash de tema de index.html).
 * Se calculan en cada build a partir del texto real, así que no se descuadran al editar el
 * script ni cuando el build se hace en Windows con saltos de línea CRLF (auditoría S-10;
 * antes la huella estaba escrita a mano en vite.config.js).
 */
export function huellasDeScriptsInline(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1])
    .filter((codigo) => codigo.trim() !== '')
    .map((codigo) => `'sha256-${createHash('sha256').update(codigo).digest('base64')}'`)
}

/** Agrega la <meta> CSP al HTML ya compilado. Ver el comentario de cspPlugin en vite.config.js. */
export function conCsp(html) {
  const csp = [
    "default-src 'self'",
    ['script-src', "'self'", ...huellasDeScriptsInline(html)].join(' '),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https://*.tile.openstreetmap.org",
    "connect-src 'self' https://gestflow.mardev.cl https://nominatim.openstreetmap.org",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')

  return html.replace(
    '<meta charset="UTF-8" />',
    `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp};" />`,
  )
}
