// @vitest-environment node
/**
 * Auditoría F-06: la app le habla de tú a la persona. Esta prueba falla si vuelve el voseo
 * («Verificá», «Podés», «querés»…) o una tilde que faltaba en los mensajes de sesión.
 *
 * Las palabras terminan en letra con tilde: en JavaScript `\b` no sirve como límite después de
 * «á» (no la cuenta como letra), por eso se usan los límites de Unicode `(?<!\p{L})` y `(?!\p{L})`.
 * La primera versión usaba `\b` y no detectaba nada; las pruebas de punta a punta del 18-11-2026
 * encontraron «Cambiá», «querés» y «Preferí» que se le habían pasado.
 */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const SRC = path.resolve(__dirname, '..')

const VOSEO_PALABRAS = [
  'Verificá', 'Podés', 'Volvé', 'Intentá', 'Probá', 'Ingresá', 'Usá', 'Elegí', 'Revisá', 'Tenés',
  'Contactá', 'Seleccioná', 'Generá', 'Escribís', 'Esperá', 'Cambiá', 'Querés', 'Preferí',
  'Completá', 'Agregá', 'Hacé', 'Cargá', 'Abrí', 'Cerrá', 'Guardá', 'Confirmá', 'Tocá', 'Pulsá',
  'Presioná', 'Buscá', 'Mirá', 'Llamá', 'Iniciá', 'Registrá', 'Creá', 'Actualizá', 'Vinculá',
  'Conectá', 'Reintentá', 'Recargá', 'Planificá', 'Escaneá', 'Pegá', 'Seguí', 'Consultá', 'Asigná', 'Necesitás', 'Sabés',
]
const VOSEO = new RegExp(
  `(?<!\\p{L})(${VOSEO_PALABRAS.flatMap((p) => [p, p.toLowerCase()]).join('|')})(?!\\p{L})`,
  'u',
)
const SIN_TILDE = /['"`][^'"`]*(?<!\p{L})(sesion activa|sesion expiro|Sesion iniciada|contrasena para|se recibio|Error de autenticacion)(?!\p{L})/u

function archivos(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return archivos(p)
    return /\.(jsx?|tsx?)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : []
  })
}

describe('textos de la app', () => {
  const fuentes = archivos(SRC).map((p) => [path.relative(SRC, p), fs.readFileSync(p, 'utf8')])

  it('la regla detecta el voseo (control de la propia prueba)', () => {
    expect(VOSEO.test('Cambiá la contraseña de tu cuenta.')).toBe(true)
    expect(VOSEO.test('¿Cómo querés vincular esta caja?')).toBe(true)
    expect(VOSEO.test('Cambia la contraseña de tu cuenta.')).toBe(false)
    expect(VOSEO.test('No hay más usuarios')).toBe(false)
  })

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
