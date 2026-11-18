// @vitest-environment node
/**
 * Auditoría S-10: la huella CSP del script inline sale del texto real. El navegador convierte CRLF
 * en LF al leer el HTML, así que con CRLF la huella tiene que ser la del texto con LF.
 */
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { conCsp, huellasDeScriptsInline } from './cspHtml.js'

const huella = (t) => `'sha256-${createHash('sha256').update(t).digest('base64')}'`
const html = (eol) => ['<head>', '<meta charset="UTF-8" />', '</head><body>', '<script>', '  tema()', '</script>', '<script type="module" src="/x.js"></script>', '</body>'].join(eol)

describe('huellasDeScriptsInline', () => {
  it('saca la huella del script inline e ignora los que tienen src', () => {
    expect(huellasDeScriptsInline(html('\n'))).toEqual([huella('\n  tema()\n')])
  })

  it('con CRLF da la misma huella que con LF, como la calcula el navegador', () => {
    expect(huellasDeScriptsInline(html('\r\n'))).toEqual([huella('\n  tema()\n')])
  })
})

describe('conCsp', () => {
  it('pone la meta CSP con esa huella en script-src', () => {
    const out = conCsp(html('\r\n'))
    expect(out).toContain(`script-src 'self' ${huella('\n  tema()\n')};`)
    expect(out).toContain("object-src 'none'")
  })
})
