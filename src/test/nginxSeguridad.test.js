/**
 * Auditoría S-06: las páginas del frontend salen con cabeceras de seguridad. En nginx, un
 * `location` con add_header propio no hereda los de afuera, así que cada location que sirve
 * archivos debe incluir el snippet. /api/ no lo incluye: el backend pone las suyas.
 */
// @vitest-environment node
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const raiz = path.resolve(__dirname, '../..')
const leer = (f) => fs.readFileSync(path.join(raiz, f), 'utf8')
const SNIPPET = '/etc/nginx/snippets/security-headers.conf'

function bloques(conf) {
  const out = {}
  for (const m of conf.matchAll(/^[ \t]*location[ \t]+([^{\n]+?)\s*\{([^}]*)\}/gm)) out[m[1].trim()] = m[2]
  return out
}

describe('nginx · cabeceras de seguridad', () => {
  const locs = bloques(leer('nginx.conf'))

  it.each(['/', '= /index.html', '/assets/'])('location %s incluye el snippet', (loc) => {
    expect(locs[loc]).toContain(`include ${SNIPPET};`)
  })

  it('/api/ no lo incluye', () => {
    expect(locs['/api/']).not.toContain('include')
  })

  it('el snippet tiene las cinco cabeceras y la imagen lo copia donde nginx lo busca', () => {
    const s = leer('nginx/security-headers.conf')
    for (const h of ['X-Frame-Options', 'X-Content-Type-Options', 'Referrer-Policy', 'Strict-Transport-Security', 'Content-Security-Policy']) {
      expect(s).toMatch(new RegExp(`add_header ${h} .+ always;`))
    }
    expect(leer('Dockerfile')).toContain(`COPY nginx/security-headers.conf ${SNIPPET}`)
  })
})

describe('nginx · tamaño de subida y compresión', () => {
  const conf = leer('nginx.conf')

  it('auditoría A-04: /api/ acepta cuerpos de hasta 6 MB (planillas de 5 MB)', () => {
    expect(bloques(conf)['/api/']).toMatch(/client_max_body_size 6m;/)
  })

  it('auditoría E-05: comprime JS, CSS y JSON', () => {
    expect(conf).toMatch(/^\s*gzip on;/m)
    expect(conf).toMatch(/gzip_types[^;]*text\/css[^;]*application\/javascript[^;]*application\/json/)
  })
})
