/** Auditoría C-04: mensajes de error en castellano, sin HTML ni rutas de campos. */
import { describe, expect, it } from 'vitest'
import { formatApiErrorDetail, mensajeParaPersona, MENSAJE_SERVIDOR_NO_DISPONIBLE } from './apiClient'

describe('formatApiErrorDetail · errores 422 de FastAPI', () => {
  it('un id mal formado en la ruta no muestra «path › local_id: Input should be…»', () => {
    const detail = [{ type: 'uuid_parsing', loc: ['path', 'local_id'], msg: 'Input should be a valid UUID, invalid character' }]
    expect(formatApiErrorDetail(detail)).toBe('El enlace o los filtros no son válidos.')
  })

  it('un campo faltante dice cuál', () => {
    expect(formatApiErrorDetail([{ type: 'missing', loc: ['body', 'name'], msg: 'Field required' }])).toBe('Falta completar el nombre.')
  })

  it('un campo inválido sin traducción conocida usa su nombre legible', () => {
    expect(formatApiErrorDetail([{ type: 'greater_than', loc: ['body', 'stock_min'], msg: 'Input should be greater than 0' }]))
      .toBe('Revisa el campo «stock min».')
  })

  it('los validadores del backend ya vienen en castellano: se deja su texto', () => {
    const detail = [{ type: 'value_error', loc: ['body', 'new_password'], msg: 'Value error, Esa contraseña es demasiado común: elige otra' }]
    expect(formatApiErrorDetail(detail)).toBe('Esa contraseña es demasiado común: elige otra')
  })

  it('no repite el mismo mensaje', () => {
    const detail = [
      { type: 'uuid_parsing', loc: ['path', 'a'], msg: 'x' },
      { type: 'uuid_parsing', loc: ['query', 'b'], msg: 'y' },
    ]
    expect(formatApiErrorDetail(detail)).toBe('El enlace o los filtros no son válidos.')
  })
})

describe('mensajeParaPersona · respuestas que no son JSON', () => {
  const PAGINA_502 = '<html><head><title>502 Bad Gateway</title></head><body><center><h1>502 Bad Gateway</h1></center><hr><center>nginx</center></body></html>'

  it.each([502, 503, 504])('un %s con la página HTML de nginx dice que el servidor no está disponible', (status) => {
    expect(mensajeParaPersona(status, PAGINA_502, 'Bad Gateway')).toBe(MENSAJE_SERVIDOR_NO_DISPONIBLE)
  })

  it('un 503 sin cuerpo también', () => {
    expect(mensajeParaPersona(503, '', 'Service Unavailable')).toBe(MENSAJE_SERVIDOR_NO_DISPONIBLE)
  })

  it('HTML con otro código no se muestra tal cual', () => {
    expect(mensajeParaPersona(500, PAGINA_502)).toBe('No se pudo completar la operación (error 500).')
  })

  it('un 503 con mensaje del backend conserva ese mensaje', () => {
    expect(mensajeParaPersona(503, 'Mercado Pago no responde')).toBe('Mercado Pago no responde')
  })
})
