/** Auditoría S-04: la regla de la clave nueva es la misma del backend. */
import { describe, expect, it } from 'vitest'
import { problemaDeClave } from './reglaClave'

describe('problemaDeClave', () => {
  it.each([
    ['corta1', /al menos 8/],
    ['soloLetrasLargas', /una letra y un número/],
    ['1234567890', /una letra y un número/],
    ['Password123', /demasiado común/],
  ])('rechaza «%s»', (clave, mensaje) => {
    expect(problemaDeClave(clave)).toMatch(mensaje)
  })

  it('no deja repetir la clave actual', () => {
    expect(problemaDeClave('ClaveTemporal2026', 'ClaveTemporal2026')).toMatch(/distinta de la actual/)
  })

  it('acepta una clave con letras y números, distinta de la actual', () => {
    expect(problemaDeClave('NuevaClave2026', 'ClaveTemporal2026')).toBeNull()
    expect(problemaDeClave('ñandú2026')).toBeNull()
  })
})
