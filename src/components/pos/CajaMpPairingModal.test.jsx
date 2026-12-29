/** Vincular una máquina de cobro a una caja física desde Caja y turnos. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import CajaMpPairingModal from './CajaMpPairingModal'
import { AuthProvider } from '../../context/AuthContext'
import {
  provisionCajaFisicaMp, getAvailableMpPos, assignExistingMpPos, getCajasFisicasByLocal,
} from '../../lib/administrativeApi'
import { asignarCajaAMaquina } from '../../lib/cajaFisica'
import { listarMaquinasDelLocal } from '../../lib/maquinasCobro'
import { listarMaquinasDelNegocio, registrarTerminal } from '../../lib/maquinasNegocio'

vi.mock('../../lib/administrativeApi', () => ({
  provisionCajaFisicaMp: vi.fn(),
  verifyCajaFisicaMpPairing: vi.fn(),
  putLocalMpLocation: vi.fn(),
  getAvailableMpPos: vi.fn(),
  assignExistingMpPos: vi.fn(),
  getCajasFisicasByLocal: vi.fn(),
}))
vi.mock('../../lib/cajaFisica', () => ({ asignarCajaAMaquina: vi.fn(), mensajeCajaFisica: (e) => e.message }))
vi.mock('../../lib/maquinasCobro', () => ({ listarMaquinasDelLocal: vi.fn() }))
vi.mock('../../lib/maquinasNegocio', () => ({ listarMaquinasDelNegocio: vi.fn(), registrarTerminal: vi.fn() }))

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

beforeEach(() => {
  vi.resetAllMocks()
  getAvailableMpPos.mockResolvedValue([])
  getCajasFisicasByLocal.mockResolvedValue([{ id: 'c1', name: 'Caja principal' }, { id: 'c2', name: 'Caja terraza' }])
  listarMaquinasDelLocal.mockResolvedValue([])
  listarMaquinasDelNegocio.mockResolvedValue({ registradas: [], sin_registrar: [] })
})

describe('CajaMpPairingModal · negocio sin cuenta de Mercado Pago', () => {
  it('al crear una caja nueva, explica que falta la cuenta del negocio y lleva a Máquinas POS', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(SIN_CUENTA)
    montar()
    await user.click(screen.getByRole('button', { name: /código QR/ }))
    expect(await screen.findByText(/todavía no tiene una cuenta de MercadoPago conectada/)).toBeInTheDocument()
    expect(screen.queryByText(/^400:/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ir a Máquinas POS' }))
    expect(screen.getByText('pantalla de Máquinas POS')).toBeInTheDocument()
  })

  it('lo mismo al buscar una máquina que ya tengo', async () => {
    const user = userEvent.setup()
    getAvailableMpPos.mockRejectedValue(SIN_CUENTA)
    montar()
    await user.click(screen.getByRole('button', { name: /máquina que ya tengo/ }))
    expect(await screen.findByRole('button', { name: 'Ir a Máquinas POS' })).toBeInTheDocument()
  })

  it('otro error sigue mostrándose tal cual, con «Reintentar»', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(new Error('500: algo falló'))
    montar()
    await user.click(screen.getByRole('button', { name: /código QR/ }))
    expect(await screen.findByText('500: algo falló')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ir a Máquinas POS' })).not.toBeInTheDocument()
  })

  it('si falta la dirección (con o sin tilde) abre el formulario de dirección', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(new Error('400: Falta completar la dirección del local: street_name.'))
    montar()
    await user.click(screen.getByRole('button', { name: /código QR/ }))
    expect(await screen.findByLabelText('Calle')).toBeInTheDocument()
  })
})

describe('CajaMpPairingModal · quién conecta la cuenta de Mercado Pago (#151)', () => {
  it('al encargado del local no le ofrece conectarla: le dice que la conecta el dueño', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(SIN_CUENTA)
    montar('Admin')
    await user.click(screen.getByRole('button', { name: /código QR/ }))
    expect(await screen.findByText(/la conecta el dueño del negocio/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ir a Máquinas POS' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Volver' })).toBeInTheDocument()
  })

  it('al superadmin tampoco: no tiene Máquinas POS', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(SIN_CUENTA)
    montar('Superadmin')
    await user.click(screen.getByRole('button', { name: /código QR/ }))
    expect(await screen.findByText(/la conecta el dueño del negocio/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ir a Máquinas POS' })).not.toBeInTheDocument()
  })
})

const elegir = async (user) => user.click(screen.getByRole('button', { name: /máquina que ya tengo/ }))

describe('CajaMpPairingModal · elegir una máquina que ya tengo', () => {
  it('ofrece también la que está en otra caja y la pasa a esta', async () => {
    const user = userEvent.setup()
    listarMaquinasDelLocal.mockResolvedValue([{ id: 'pm-1', nombre: 'Point barra', cajaFisicaId: 'c2', activa: true, proveedor: 'mercadopago' }])
    asignarCajaAMaquina.mockResolvedValue({})
    montar()
    await elegir(user)
    const opcion = await screen.findByRole('button', { name: /Point barra/ })
    expect(opcion).toHaveTextContent('Ahora está en Caja terraza')
    await user.click(opcion)
    expect(asignarCajaAMaquina).toHaveBeenCalledWith('pm-1', 'c1')
    expect(await screen.findByText('«Point barra» quedó en Caja principal.')).toBeInTheDocument()
  })

  it('al dueño le ofrece la que solo ve Mercado Pago: la agrega al local y la deja en la caja', async () => {
    const user = userEvent.setup()
    listarMaquinasDelNegocio.mockResolvedValue({ registradas: [], sin_registrar: [{ terminal_id: 'N950__0001', name: 'Point nuevo' }] })
    registrarTerminal.mockResolvedValue({ id: 'dev-9', caja_fisica_id: null })
    assignExistingMpPos.mockResolvedValue({ pairing_status: 'paired', terminal_id: 'N950__0001' })
    montar()
    await elegir(user)
    await user.click(await screen.findByRole('button', { name: /Point nuevo/ }))
    expect(registrarTerminal).toHaveBeenCalledWith({ terminalId: 'N950__0001', localId: 'l1', nombre: 'Point nuevo' })
    expect(assignExistingMpPos).toHaveBeenCalledWith('c1', 'dev-9')
    expect(await screen.findByText('Máquina vinculada')).toBeInTheDocument()
  })

  it('si al agregarla el backend la dejó en otra caja, la mueve a la elegida', async () => {
    const user = userEvent.setup()
    listarMaquinasDelNegocio
      .mockResolvedValueOnce({ registradas: [], sin_registrar: [{ terminal_id: 'N950__0001', name: 'Point nuevo' }] })
      .mockResolvedValue({ registradas: [{ id: 'pm-9', terminal_id: 'N950__0001' }], sin_registrar: [] })
    registrarTerminal.mockResolvedValue({ id: 'dev-9', caja_fisica_id: 'c2' })
    asignarCajaAMaquina.mockResolvedValue({})
    montar()
    await elegir(user)
    await user.click(await screen.findByRole('button', { name: /Point nuevo/ }))
    expect(await screen.findByText('Máquina vinculada')).toBeInTheDocument()
    expect(asignarCajaAMaquina).toHaveBeenCalledWith('pm-9', 'c1')
    expect(assignExistingMpPos).not.toHaveBeenCalled()
  })

  it('muestra las registradas sin esperar a que Mercado Pago responda', async () => {
    const user = userEvent.setup()
    getAvailableMpPos.mockResolvedValue([{ id: 'dev-1', name: 'Point barra', terminal_id: 'N950__0001' }])
    listarMaquinasDelNegocio.mockReturnValue(new Promise(() => {}))
    montar()
    await elegir(user)
    expect(await screen.findByRole('button', { name: /Point barra/ })).toBeEnabled()
    expect(screen.getByRole('status')).toHaveTextContent('Buscando en Mercado Pago')
  })

  it('el encargado no agrega máquinas: si no hay, le dice que la agrega el dueño', async () => {
    const user = userEvent.setup()
    montar('Admin')
    await elegir(user)
    expect(await screen.findByText(/pídele al dueño que la agregue/)).toBeInTheDocument()
    expect(listarMaquinasDelNegocio).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Ir a Máquinas POS' })).not.toBeInTheDocument()
  })
})

describe('CajaMpPairingModal · vincular con código QR', () => {
  it('con la cuenta conectada por token no dice que falta la cuenta', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockRejectedValue(new Error('Reconectá la cuenta MercadoPago por OAuth (Conectar con MercadoPago) para poder provisionar automáticamente — con token manual no alcanza.'))
    montar()
    await user.click(screen.getByRole('button', { name: /código QR/ }))
    expect(await screen.findByText(/conectada con un token/)).toBeInTheDocument()
    expect(screen.queryByText(/todavía no tiene una cuenta/)).not.toBeInTheDocument()
  })

  it('dice con qué nombre aparece la caja en la máquina', async () => {
    const user = userEvent.setup()
    provisionCajaFisicaMp.mockResolvedValue({})
    montar()
    await user.click(screen.getByRole('button', { name: /código QR/ }))
    expect(await screen.findByText('«Caja c1»')).toBeInTheDocument()
  })
})
