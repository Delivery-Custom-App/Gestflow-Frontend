/** Vincular una caja física: sin cuenta de Mercado Pago en el negocio, lleva a Máquinas POS. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import CajaMpPairingModal from './CajaMpPairingModal'
import { AuthProvider } from '../../context/AuthContext'
import { provisionCajaFisicaMp, getAvailableMpPos } from '../../lib/administrativeApi'

vi.mock('../../lib/administrativeApi', () => ({
  provisionCajaFisicaMp: vi.fn(),
  verifyCajaFisicaMpPairing: vi.fn(),
  putLocalMpLocation: vi.fn(),
  getAvailableMpPos: vi.fn(),
  assignExistingMpPos: vi.fn(),
}))

const SIN_CUENTA = new Error('400: Conectá la cuenta MercadoPago del local antes de provisionar una Caja')

const montar = (userRole = 'Admin Negocio') => render(
  <AuthProvider user={{ id: 'u1' }} userRole={userRole} logout={vi.fn()}>
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<CajaMpPairingModal caja={{ id: 'c1', name: 'Caja principal' }} localId="l1" onClose={vi.fn()} onUpdated={vi.fn()} />} />
        <Route path="/maquinas" element={<p>pantalla de Máquinas POS</p>} />
      </Routes>
    </MemoryRouter>
  </AuthProvider>,
)

beforeEach(() => { vi.clearAllMocks() })

describe('CajaMpPairingModal · negocio sin cuenta de Mercado Pago', () => {
  it('al crear una caja nueva, explica que falta la cuenta del negocio y lleva a Máquinas POS', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(SIN_CUENTA)
    montar()
    await user.click(screen.getByRole('button', { name: /Crear una Caja nueva/ }))
    expect(await screen.findByText(/todavía no tiene una cuenta de MercadoPago conectada/)).toBeInTheDocument()
    expect(screen.queryByText(/^400:/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ir a Máquinas POS' }))
    expect(screen.getByText('pantalla de Máquinas POS')).toBeInTheDocument()
  })

  it('lo mismo al buscar un POS que ya existe', async () => {
    const user = userEvent.setup()
    getAvailableMpPos.mockRejectedValue(SIN_CUENTA)
    montar()
    await user.click(screen.getByRole('button', { name: /Usar un POS que ya existe/ }))
    expect(await screen.findByRole('button', { name: 'Ir a Máquinas POS' })).toBeInTheDocument()
  })

  it('otro error sigue mostrándose tal cual, con «Reintentar»', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(new Error('500: algo falló'))
    montar()
    await user.click(screen.getByRole('button', { name: /Crear una Caja nueva/ }))
    expect(await screen.findByText('500: algo falló')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ir a Máquinas POS' })).not.toBeInTheDocument()
  })

  it('si falta la dirección (con o sin tilde) abre el formulario de dirección', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(new Error('400: Falta completar la dirección del local: street_name.'))
    montar()
    await user.click(screen.getByRole('button', { name: /Crear una Caja nueva/ }))
    expect(await screen.findByLabelText('Calle')).toBeInTheDocument()
  })
})

describe('CajaMpPairingModal · quién conecta la cuenta de Mercado Pago (#151)', () => {
  it('al encargado del local no le ofrece conectarla: le dice que la conecta el dueño', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(SIN_CUENTA)
    montar('Admin')
    await user.click(screen.getByRole('button', { name: /Crear una Caja nueva/ }))
    expect(await screen.findByText(/la conecta el dueño del negocio/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ir a Máquinas POS' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Volver' })).toBeInTheDocument()
  })

  it('al superadmin tampoco: no tiene Máquinas POS', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(SIN_CUENTA)
    montar('Superadmin')
    await user.click(screen.getByRole('button', { name: /Crear una Caja nueva/ }))
    expect(await screen.findByText(/la conecta el dueño del negocio/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ir a Máquinas POS' })).not.toBeInTheDocument()
  })
})
