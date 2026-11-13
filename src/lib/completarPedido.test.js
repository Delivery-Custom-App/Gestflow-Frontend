/** Auditoría C-03: cobrar una mesa en efectivo ya no empieza con un 400 de transición inválida. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from './apiClient'
import { completeOrderCash } from './salesApi'

vi.mock('./apiClient', () => ({ apiRequest: vi.fn(), getOptionalAuthContext: vi.fn() }))

const estados = () => apiRequest.mock.calls.map(([, o]) => o.body.status)
const transicionInvalida = () => Object.assign(new Error('Transición inválida: ready → preparing para RESTAURANT'), { status: 400, detail: 'Transición inválida: ready → preparing para RESTAURANT' })

beforeEach(() => {
  vi.clearAllMocks()
  apiRequest.mockResolvedValue({ id: 'o-1', status: 'completed' })
})

describe('completeOrderCash', () => {
  it('con el pedido abierto recorre los pasos antes de completar, sin un intento que falle', async () => {
    await completeOrderCash('o-1', 5000, null, 0, { estadoActual: 'open' })
    expect(estados()).toEqual(['preparing', 'ready', 'completed'])
    expect(apiRequest.mock.calls.at(-1)[1].body).toMatchObject({ status: 'completed', payment_method: 'cash', tip_amount: 0 })
  })

  it('con el pedido listo completa directo', async () => {
    await completeOrderCash('o-1', 5000, null, 0, { estadoActual: 'ready' })
    expect(estados()).toEqual(['completed'])
  })

  it('si la cocina ya lo había avanzado, se salta el paso que responde 400 y completa igual', async () => {
    apiRequest.mockRejectedValueOnce(transicionInvalida())
    await completeOrderCash('o-1', 5000, null, 0, { estadoActual: 'preparing' })
    expect(estados()).toEqual(['ready', 'completed'])
  })

  it('un error que no es de transición se informa', async () => {
    apiRequest.mockRejectedValueOnce(Object.assign(new Error('Hay un cobro con tarjeta en curso'), { status: 409 }))
    await expect(completeOrderCash('o-1', 5000, null, 0, { estadoActual: 'open' })).rejects.toThrow('cobro con tarjeta')
  })

  it('sin el estado (venta directa) completa directo, como antes', async () => {
    await completeOrderCash('o-1', 5000, null, 0)
    expect(estados()).toEqual(['completed'])
  })

  it('sin el estado, si es de restaurante, recorre los pasos tras el 400 (como antes)', async () => {
    apiRequest.mockRejectedValueOnce(transicionInvalida())
    await completeOrderCash('o-1', 5000, null, 0)
    expect(estados()).toEqual(['completed', 'preparing', 'ready', 'completed'])
  })
})
