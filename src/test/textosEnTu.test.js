// @vitest-environment node
/**
 * Auditoría F-06: la app le habla de tú a la persona. Esta prueba falla si vuelve el voseo
 * («Verificá», «Podés», «volvé»…) o una tilde que faltaba en los mensajes de sesión.
 */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const SRC = path.resolve(__dirname, '..')
const VOSEO = /\b(Verificá|verificá|Podés|podés|Volvé|volvé|Intentá|intentá|Probá|probá|Ingresá|ingresá|Usá|usá|Elegí|elegí|Revisá|revisá|Tenés|tenés|Contactá|contactá|Seleccioná|seleccioná|Generá|generá|escribís|Esperá|esperá)\b/
const SIN_TILDE = /['"`][^'"`]*\b(sesion activa|sesion expiro|contrasena para|se recibio|Error de autenticacion)\b/

function archivos(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return archivos(p)
    return /\.(jsx?|tsx?)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : []
  })
}

describe('textos de la app', () => {
  const fuentes = archivos(SRC).map((p) => [path.relative(SRC, p), fs.readFileSync(p, 'utf8')])

  it('sin voseo', () => {
    const con = fuentes.filter(([, t]) => VOSEO.test(t)).map(([p, t]) => `${p}: ${t.match(VOSEO)[0]}`)
    expect(con).toEqual([])
  })

  it('sin las tildes que faltaban', () => {
    const con = fuentes.filter(([, t]) => SIN_TILDE.test(t)).map(([p]) => p)
    expect(con).toEqual([])
  })

  it('index.html declara el idioma castellano', () => {
    expect(fs.readFileSync(path.resolve(SRC, '../index.html'), 'utf8')).toMatch(/<html lang="es">/)
  })
})
