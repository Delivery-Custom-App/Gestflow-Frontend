/** Auditoría S-04: la regla de la clave nueva es la misma del backend. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { claveAlAzar, problemaDeClave } from './reglaClave'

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

describe('claveAlAzar', () => {
  afterEach(() => vi.restoreAllMocks())

  it('si el sorteo sale sin números, sortea la clave entera de nuevo', () => {
    // «a» es la letra 0 del alfabeto y «2» el último carácter.
    const sorteos = [Array(12).fill(0), [...Array(11).fill(0), 2]]
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((arr) => { arr.set(sorteos.shift()); return arr })
    expect(claveAlAzar('ab2')).toBe('aaaaaaaaaaa2')
    expect(crypto.getRandomValues).toHaveBeenCalledTimes(2)
  })

  it('todas cumplen la regla y tienen el largo pedido', () => {
    for (let i = 0; i < 500; i++) {
      const clave = claveAlAzar('abcdefghijkmnopqrstuvwxyz23456789', 10)
      expect(clave).toHaveLength(10)
      expect(problemaDeClave(clave)).toBeNull()
    }
  })
})
