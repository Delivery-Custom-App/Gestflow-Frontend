import { createHash } from 'node:crypto'

/**
 * Huellas sha256 de los <script> inline del HTML (el anti-flash de tema de index.html).
 * Se calculan en cada build a partir del texto real, así no se descuadran al editar el script
 * (auditoría S-10; antes la huella estaba escrita a mano en vite.config.js).
 *
 * El navegador convierte CRLF en LF al leer el HTML, antes de calcular la huella del script, así
 * que aquí se hace lo mismo: un build hecho en Windows (con CRLF en el archivo) da la misma
 * huella que uno hecho en Linux. Las pruebas de punta a punta del 18-11-2026 lo detectaron: la
 * versión anterior calculaba sobre el CRLF y el navegador bloqueaba el script.
 */
export function huellasDeScriptsInline(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1])
    .filter((codigo) => codigo.trim() !== '')
    .map((codigo) => `'sha256-${createHash('sha256').update(codigo.replace(/\r\n?/g, '\n')).digest('base64')}'`)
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
