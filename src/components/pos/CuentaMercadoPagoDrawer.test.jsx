/** Cuenta de Mercado Pago: una sola por negocio, administrada desde Máquinas POS. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CuentaMercadoPagoDrawer from './CuentaMercadoPagoDrawer'
import { apiRequest } from '../../lib/apiClient'

vi.mock('../../lib/apiClient', () => ({ apiRequest: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

let conectada
const montar = (cantidadLocales = 3) => render(
  <CuentaMercadoPagoDrawer localId="l1" cantidadLocales={cantidadLocales} onClose={() => {}} />,
)

beforeEach(() => {
  vi.clearAllMocks()
  apiRequest.mockImplementation(async (ruta, opciones) => {
    if (opciones?.method === 'DELETE') conectada = false
    if (opciones?.method === 'PUT') conectada = true
    if (opciones?.method) return {}
    return { configured: conectada, oauth_available: true }
  })
})
afterEach(() => { vi.unstubAllGlobals() })

describe('CuentaMercadoPagoDrawer', () => {
  it('sin cuenta, dice que es una sola para el negocio y deja conectarla con OAuth o con un token', async () => {
    conectada = false
    const user = userEvent.setup()
    montar()
    expect(await screen.findByRole('button', { name: /Conectar con MercadoPago/ })).toBeEnabled()
    expect(screen.getByText(/sirve para todos tus locales/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Opciones avanzadas/ }))
    await user.type(screen.getByLabelText('Token de acceso de MercadoPago'), 'token-de-prueba')
    await user.click(screen.getByRole('button', { name: 'Conectar' }))
    expect(await screen.findByText('Cuenta conectada')).toBeInTheDocument()
    expect(apiRequest).toHaveBeenCalledWith('/locals/l1/mp-settings', { method: 'PUT', body: { access_token: 'token-de-prueba' } })
  })

  it('si la ventana de Mercado Pago se cierra sin que llegue su aviso, consulta y muestra la cuenta conectada', async () => {
    conectada = false
    const ventana = { closed: false }
    vi.stubGlobal('open', vi.fn(() => ventana))
    const user = userEvent.setup()
    montar()
    await user.click(await screen.findByRole('button', { name: /Conectar con MercadoPago/ }))
    // Autorizó: el backend ya la tiene, pero el aviso llegó de otra dirección y se descartó.
    conectada = true
    ventana.closed = true
    expect(await screen.findByText('Cuenta conectada', {}, { timeout: 3000 })).toBeInTheDocument()
  })

  it('antes de desconectar avisa que alcanza a todos los locales; si se cancela, no hace nada', async () => {
    conectada = true
    const confirmar = vi.fn(() => false)
    vi.stubGlobal('confirm', confirmar)
    const user = userEvent.setup()
    montar(3)
    await user.click(await screen.findByRole('button', { name: /Desconectar/ }))
    expect(confirmar).toHaveBeenCalledWith(expect.stringMatching(/los 3 locales del negocio.*volver a vincular cada caja/))
    expect(apiRequest).not.toHaveBeenCalledWith('/locals/l1/mp-settings', { method: 'DELETE' })
  })

  it('al desconectar vuelve a consultar y deja conectar otra cuenta enseguida', async () => {
    conectada = true
    vi.stubGlobal('confirm', vi.fn(() => true))
    const user = userEvent.setup()
    montar()
    await user.click(await screen.findByRole('button', { name: /Desconectar/ }))
    expect(apiRequest).toHaveBeenCalledWith('/locals/l1/mp-settings', { method: 'DELETE' })
    await waitFor(() => expect(screen.getByRole('button', { name: /Conectar con MercadoPago/ })).toBeEnabled())
  })
})
