/** Auditoría B-08: el turno del vendedor sin máquina de cobro no ofrece la tarjeta. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import MercadoPagoModal from './MercadoPagoModal'
import { TurnoVendedorContext } from '../../context/turnoVendedor'
import { listarMaquinasDelLocal, mapMaquina } from '../../lib/maquinasCobro'

vi.mock('../../lib/cobroTarjeta', async (importOriginal) => ({
  ...(await importOriginal()),
  getPointOrderStatus: vi.fn(() => Promise.resolve({ order_status: 'OPEN' })),
}))
vi.mock('../../lib/maquinasCobro', async (importOriginal) => ({ ...(await importOriginal()), listarMaquinasDelLocal: vi.fn() }))

const MAQUINA = mapMaquina({ id: 'm-1', display_name: 'Point caja', provider: 'mercadopago', is_active: true, caja_fisica_id: 'cf-1', ocupacion: 1, usuarios: [] })

const montar = (turno, props = {}) => render(
  <TurnoVendedorContext.Provider value={{ turno }}>
    <MercadoPagoModal open orderId="o-1" total={4400} description="Venta" onSuccess={vi.fn()} onClose={vi.fn()} {...props} />
  </TurnoVendedorContext.Provider>,
)

beforeEach(() => { vi.clearAllMocks() })

describe('MercadoPagoModal · turno sin máquina', () => {
  it('al paso: la caja del turno no tiene máquina → solo efectivo, con el aviso', async () => {
    listarMaquinasDelLocal.mockResolvedValue([])
    montar({ id: 't-1', local_id: 'l-1', caja_fisica_id: 'cf-9' }, { alPaso: true })
    expect(await screen.findByText(/no tiene máquina de cobro: solo puedes cobrar en efectivo/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /MercadoPago Point/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Efectivo/ })).toBeInTheDocument()
  })

  it('al paso: la caja del turno tiene máquina → ofrece la tarjeta', async () => {
    listarMaquinasDelLocal.mockResolvedValue([MAQUINA])
    montar({ id: 't-1', local_id: 'l-1', caja_fisica_id: 'cf-1' }, { alPaso: true })
    await waitFor(() => expect(listarMaquinasDelLocal).toHaveBeenCalledWith('l-1'))
    expect(screen.getByRole('button', { name: /MercadoPago Point/ })).toBeInTheDocument()
    expect(screen.queryByText(/solo puedes cobrar en efectivo/)).not.toBeInTheDocument()
  })

  it('restaurante: un turno sin máquina elegida → solo efectivo', async () => {
    listarMaquinasDelLocal.mockResolvedValue([MAQUINA])
    montar({ id: 't-1', local_id: 'l-1', pos_machine_id: null })
    expect(await screen.findByText(/solo puedes cobrar en efectivo/)).toBeInTheDocument()
  })

  it('si no se pueden consultar las máquinas, ofrece la tarjeta igual (el backend explica)', async () => {
    listarMaquinasDelLocal.mockRejectedValue(new Error('sin red'))
    montar({ id: 't-1', local_id: 'l-1', pos_machine_id: 'm-1' })
    await waitFor(() => expect(listarMaquinasDelLocal).toHaveBeenCalled())
    expect(screen.getByRole('button', { name: /MercadoPago Point/ })).toBeInTheDocument()
  })
})

describe('MercadoPagoModal · auditoría B-15: propina', () => {
  it('solo acepta dígitos', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    const user = userEvent.setup()
    render(<MercadoPagoModal open orderId="o-1" total={4400} description="Venta" onSuccess={vi.fn()} onClose={vi.fn()} />)
    const campo = screen.getByLabelText('Monto de propina')
    await user.clear(campo)
    await user.type(campo, '-5e2.5')
    expect(campo).toHaveValue('525')
  })

  it('mayor que el consumo: avisa y no deja cobrar', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    const user = userEvent.setup()
    render(<MercadoPagoModal open orderId="o-1" total={4400} description="Venta" onSuccess={vi.fn()} onClose={vi.fn()} />)
    const campo = screen.getByLabelText('Monto de propina')
    await user.clear(campo)
    await user.type(campo, '44000')
    expect(screen.getByRole('alert')).toHaveTextContent('no puede ser mayor que el consumo')
    expect(screen.getByRole('button', { name: /Efectivo/ })).toBeDisabled()
    await user.clear(campo)
    await user.type(campo, '440')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Efectivo/ })).toBeEnabled()
  })
})

describe('MercadoPagoModal · auditoría B-02: a dónde va la propina', () => {
  it('con propina explica que en efectivo queda en la caja', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    const user = userEvent.setup()
    render(<MercadoPagoModal open orderId="o-1" total={4500} description="Venta" onSuccess={vi.fn()} onClose={vi.fn()} />)
    expect(screen.queryByText(/la propina queda en la caja/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '10%' }))
    expect(screen.getByText(/En efectivo, la propina queda en la caja y se suma al cierre/)).toBeInTheDocument()
  })
})
