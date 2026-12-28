import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import AdministrativeModule from './AdministrativeModule'
import userEvent from '@testing-library/user-event'
import { AuthProvider } from '../context/AuthContext'
import { listUsers } from '../lib/apiClient'
import { V2_FEATURES } from '../lib/v2Features'
import { cambiarEstadoCajaFisica, createCaja, eliminarCajaFisica, getCajasByLocal, getCajasFisicasByLocal, getOrdersByLocal, getResumenDiario, getVentasIndicadores, listarCajasFisicas } from '../lib/administrativeApi'

import { apiRequest } from '../lib/apiClient'

vi.mock('../lib/apiClient', async (importOriginal) => ({
  ...(await importOriginal()),
  getAuthContext: vi.fn(() => Promise.resolve({ token: 'test-token' })),
  apiRequest: vi.fn(() => Promise.resolve([])),
  listUsers: vi.fn(() => Promise.resolve([
    { id: 'u-ana', first_name: 'Ana', last_name: 'Rojas' },
    { id: 'u-beto', first_name: 'Beto', last_name: 'Soto' },
  ])),
}))

vi.mock('../lib/inventoryApi', async (importOriginal) => ({
  ...(await importOriginal()),
  getLocalById: vi.fn(() => Promise.resolve({ id: 'loc-1', name: 'Sucursal Centro' })),
}))

vi.mock('../hooks/useSelectedLocal', () => ({
  useSelectedLocal: () => null,
}))

vi.mock('./pos/CajaMpPairingModal', () => ({ default: () => null }))
vi.mock('./pos/CajaFisicaModal', () => ({ default: () => <div>modal de caja física</div> }))
vi.mock('./pos/TicketModal', () => ({ default: ({ tipo }) => <div>ticket de {tipo}</div> }))

// recharts no dibuja en jsdom: basta con verificar qué datos recibe el gráfico.
vi.mock('./charts/IncomeChart', () => ({
  default: ({ data }) => <p>Tendencia: {data.length} días</p>,
}))

const recent = new Date().toISOString()

const mockOrders = [
  {
    id: 'ord-1', status: 'completed', total_amount: 5000, payment_method: 'cash', created_at: recent,
    items: [{ product_name: 'Café Americano', quantity: 2, unit_price: 2500 }],
  },
  {
    id: 'ord-2', status: 'completed', total_amount: 4500, payment_method: 'debit', created_at: recent,
    items: [{ product_name: 'Sandwich Ave Palta', quantity: 1, unit_price: 4500 }],
  },
]

const mockCajas = [
  { id: 'caja-1', name: 'Turno 1', caja_fisica_id: 'cf-1', cashier_user_id: 'u-ana', business_date: '2026-09-13', is_active: true, mp: null },
  { id: 'caja-2', name: 'Turno 2', caja_fisica_id: 'cf-2', cashier_user_id: 'u-beto', business_date: '2026-09-12', is_active: false, status: 'closed', mp: null },
]

const mockIndicadores = {
  hoy: { total: 9500, ordenes: 2 },
  porMetodo: { efectivo: 5000, tarjetas: 4500, otros: 0 },
  tendencia: Array.from({ length: 7 }, (_, i) => ({ date: `2${i}/09`, ingresos: 1000 * i, promedio: 3000 })),
  topProductos: [
    { product_id: 'p1', product_name: 'Café Americano', units_sold: 2, revenue: 5000 },
    { product_id: 'p2', product_name: 'Sandwich Ave Palta', units_sold: 1, revenue: 4500 },
  ],
}

const mockResumenDiario = {
  business_date: '2026-09-26',
  monto_apertura_total: '100000.00',
  total_ingresos: '9400.00',
  total_esperado: '109400.00',
  por_caja_fisica: [
    {
      caja_fisica_id: 'cf-1',
      nombre: 'Caja principal',
      monto_apertura_total: '100000.00',
      total_ingresos: '9400.00',
      total_esperado: '109400.00',
      cajas: [
        { caja_id: 'caja-1', status: 'open', monto_apertura: '50000.00', total_ingresos: '9400.00' },
        { caja_id: 'caja-2', status: 'closed', monto_apertura: '50000.00', total_ingresos: '0.00' },
      ],
    },
  ],
}

const mockCajasFisicas = [
  { id: 'cf-1', name: 'Caja principal', is_active: true, mp: null, mpDisponible: true },
  { id: 'cf-2', name: 'Caja terraza', is_active: true, mp: { pairing_status: 'paired', terminal_id: 'PAX-123' }, mpDisponible: true },
]

vi.mock('../lib/administrativeApi', async (importOriginal) => ({
  ...(await importOriginal()),
  getOrdersByLocal: vi.fn((_localId, _token, { limit = 50, offset = 0 } = {}) => Promise.resolve({ orders: mockOrders, total: 53, limit, offset })),
  getLocalDashboard: vi.fn(() => Promise.resolve({ monthly_sales: 120000 })),
  getCajasByLocal: vi.fn(() => Promise.resolve(mockCajas)),
  getCajasFisicasByLocal: vi.fn(() => Promise.resolve(mockCajasFisicas)),
  getVentasIndicadores: vi.fn(() => Promise.resolve(mockIndicadores)),
  getResumenDiario: vi.fn(() => Promise.resolve(mockResumenDiario)),
  listarCajasFisicas: vi.fn(() => Promise.resolve(mockCajasFisicas)),
  createCaja: vi.fn(() => Promise.resolve({ id: 'caja-9', caja_fisica_id: 'cf-1' })),
  cambiarEstadoCajaFisica: vi.fn(() => Promise.resolve({})),
  eliminarCajaFisica: vi.fn(() => Promise.resolve()),
}))

// El módulo lee el rol del contexto: las cajas físicas son supervisorias y no
// se muestran a quien atiende. Por defecto se monta como dueña del negocio.
function renderAdmin(section, userRole = 'Admin Negocio') {
  return render(
    <AuthProvider user={{ id: 'u-1' }} userRole={userRole} logout={() => {}}>
      <MemoryRouter initialEntries={[`/local/loc-1/administrativo/${section}`]}>
        <Routes>
          <Route path="/local/:localId/administrativo/:sectionId?" element={<AdministrativeModule />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

describe('AdministrativeModule', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('con la bandera fondoEmergencia apagada, la sección no existe y su dirección lleva a Ventas', async () => {
    V2_FEATURES.fondoEmergencia = false
    try {
      renderAdmin('fondo-emergencia')
      expect(await screen.findByRole('heading', { name: 'Ventas' })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Fondo de emergencia' })).not.toBeInTheDocument()
    } finally {
      V2_FEATURES.fondoEmergencia = true
    }
  })

  it('la bandera está encendida: Administración tiene la sección "Fondo de emergencia"', async () => {
    expect(V2_FEATURES.fondoEmergencia).toBe(true)
    renderAdmin('fondo-emergencia', 'Admin')
    expect(await screen.findByRole('heading', { name: 'Fondo de emergencia' })).toBeInTheDocument()
    expect(await screen.findByText(/todavía no tiene fondo de emergencia/)).toBeInTheDocument()
  })

  it.each(['rendiciones', 'reportes', 'alertas', 'bonos', 'dashboard'])(
    'redirige la sección eliminada "%s" a Ventas',
    async (section) => {
      renderAdmin(section)

      expect(await screen.findByRole('heading', { name: 'Ventas' })).toBeInTheDocument()
      await waitFor(() => expect(getVentasIndicadores).toHaveBeenCalledWith('loc-1'))
    },
  )

  it('Ventas incluye la tendencia y el top de productos, en «Últimos 7 días»', async () => {
    const user = userEvent.setup()
    renderAdmin('ventas')

    // «Hoy» es lo primero que se ve; la semana está en su propio botón.
    expect(await screen.findByRole('tab', { name: /Hoy/, selected: true })).toBeInTheDocument()
    expect(screen.queryByText('Tendencia: 7 días')).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Últimos 7 días' }))
    expect(await screen.findByText('Tendencia: 7 días')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cargar detalle de órdenes' })).not.toBeInTheDocument()
    const topPanel = screen.getByRole('heading', { name: 'Top Productos' }).closest('article')
    expect(within(topPanel).getByText('Café Americano')).toBeInTheDocument()
    expect(within(topPanel).getByText('Sandwich Ave Palta')).toBeInTheDocument()
  })

  it('los indicadores salen de los reportes agregados, sin descargar el histórico de órdenes', async () => {
    renderAdmin('ventas')

    await waitFor(() => expect(getVentasIndicadores).toHaveBeenCalledWith('loc-1'))
    expect(getOrdersByLocal).not.toHaveBeenCalled()

    // Los KPI del día vienen del backend, no de sumar órdenes en el navegador.
    const kpi = (await screen.findByText('Total Hoy')).closest('article')
    expect(within(kpi).getByText('$9.500')).toBeInTheDocument()
    expect(within(kpi).getByText('2 ventas')).toBeInTheDocument()
  })

  it('cada tarjeta de ventas tiene su color: total en ámbar, efectivo en verde, tarjetas en azul y otros en violeta', async () => {
    renderAdmin('ventas')

    const color = async (label) => (await screen.findByText(label)).closest('article').dataset.accent
    expect(await color('Total Hoy')).toBe('amber')
    expect(await color('Efectivo')).toBe('green')
    expect(await color('Tarjetas')).toBe('blue')
    expect(await color('Otros')).toBe('violet')
  })

  it('el detalle orden por orden se descarga solo si el usuario lo pide', async () => {
    const user = userEvent.setup()
    renderAdmin('ventas')

    const boton = await screen.findByRole('button', { name: 'Cargar detalle de órdenes' })
    expect(getOrdersByLocal).not.toHaveBeenCalled()
    expect(screen.queryByText(/Mostrando \d/)).not.toBeInTheDocument()

    await user.click(boton)

    await waitFor(() => expect(getOrdersByLocal).toHaveBeenCalledWith('loc-1', 'test-token', expect.objectContaining({ limit: 50, offset: 0 })))
    // #161: el detalle está en «Hoy»: pide solo las órdenes de hoy.
    const filtros = getOrdersByLocal.mock.calls[0][2]
    expect(filtros.dateFrom).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00$/)
    expect(filtros.dateTo).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00$/)
    expect(filtros.dateTo > filtros.dateFrom).toBe(true)
    expect(await screen.findByRole('heading', { name: 'Detalle de órdenes' })).toBeInTheDocument()
    expect(screen.getByText('Mostrando 1–2 de 53 órdenes.')).toBeInTheDocument()
  })

  it('el panel "Ventas del Día" ya no se muestra al cargar el detalle', async () => {
    const user = userEvent.setup()
    renderAdmin('ventas')

    await user.click(await screen.findByRole('button', { name: 'Cargar detalle de órdenes' }))
    expect(await screen.findByRole('heading', { name: 'Detalle de órdenes' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Ventas del Día' })).not.toBeInTheDocument()
    expect(screen.queryByText(/últimas 24 h/)).not.toBeInTheDocument()
  })

  it('Ventas pagina el detalle y solicita la siguiente página usando offset', async () => {
    const user = userEvent.setup()
    getOrdersByLocal.mockImplementation((_localId, _token, { limit = 50, offset = 0 } = {}) => Promise.resolve({
      orders: offset ? [mockOrders[0]] : mockOrders,
      total: 53,
      limit,
      offset,
    }))
    renderAdmin('ventas')

    await user.click(await screen.findByRole('button', { name: 'Cargar detalle de órdenes' }))
    expect(await screen.findByText('Mostrando 1–2 de 53 órdenes.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))

    await waitFor(() => expect(getOrdersByLocal).toHaveBeenLastCalledWith('loc-1', 'test-token', expect.objectContaining({ limit: 50, offset: 50 })))
    expect(await screen.findByText('Mostrando 51–51 de 53 órdenes.')).toBeInTheDocument()
    expect(screen.getByText('Página 2')).toBeInTheDocument()
  })

  it('Caja y turnos vincula MercadoPago desde las cajas físicas, no desde los turnos', async () => {
    renderAdmin('flujo-caja')

    // El panel de cajas físicas es el que ofrece la vinculación.
    const panelFisicas = (await screen.findByRole('heading', { name: 'Cajas físicas' })).closest('article')
    expect(within(panelFisicas).getByText('Caja principal')).toBeInTheDocument()
    expect(within(panelFisicas).getByText('PAX-123')).toBeInTheDocument()
    // Una acción de vinculación por caja física (además de crear y renombrar).
    expect(within(panelFisicas).getByRole('button', { name: 'Vincular MP' })).toBeInTheDocument()
    expect(within(panelFisicas).getByRole('button', { name: 'Ver vinculación' })).toBeInTheDocument()

    // La tabla de turnos ya no habla de MercadoPago: ese estado era por caja física.
    const panelTurnos = screen.getByRole('heading', { name: 'Turnos de caja' }).closest('article')
    expect(within(panelTurnos).queryByText('MercadoPago')).not.toBeInTheDocument()
    expect(within(panelTurnos).queryByText('Vincular MP')).not.toBeInTheDocument()
  })

  it('el resumen del día está en Ventas, no en Caja y turnos', async () => {
    renderAdmin('flujo-caja')
    await screen.findByRole('heading', { name: 'Turnos de caja' })
    expect(screen.queryByRole('heading', { name: 'Resumen del día' })).not.toBeInTheDocument()
  })

  it('el resumen del día muestra el detalle por caja física, no un mensaje de "sin cajas"', async () => {
    renderAdmin('ventas')

    const resumen = (await screen.findByRole('heading', { name: 'Resumen del día' })).closest('article')
    expect(within(resumen).queryByText(/Todavía no se abrió ninguna caja/)).not.toBeInTheDocument()
    expect(within(resumen).getByText('Detalle por caja física')).toBeInTheDocument()
    expect(within(resumen).getByText('Caja principal')).toBeInTheDocument()
    // Dos turnos del día, uno de ellos abierto.
    expect(within(resumen).getByText('2 · 1 abierto')).toBeInTheDocument()
  })

  it('auditoría B-02: el resumen del día muestra las propinas de hoy', async () => {
    getResumenDiario.mockResolvedValueOnce({
      ...mockResumenDiario,
      propinas_por_medio: { efectivo: '1000.00', tarjeta: '500.00', transferencia: '0.00', otros: '0.00' },
      total_propinas: '1500.00',
    })
    renderAdmin('ventas')
    const resumen = (await screen.findByRole('heading', { name: 'Resumen del día' })).closest('article')
    expect(within(resumen).getByTestId('propinas-dia')).toHaveTextContent('Efectivo $1.000 · Tarjeta $500')
  })

  it('auditoría B-02: sin propinas (o con un backend anterior) no muestra la tarjeta', async () => {
    renderAdmin('ventas')
    const resumen = (await screen.findByRole('heading', { name: 'Resumen del día' })).closest('article')
    expect(within(resumen).queryByTestId('propinas-dia')).not.toBeInTheDocument()
  })

  it('T-63: egresos, efectivo esperado y diferencias del local, de cada caja física y de cada turno', async () => {
    getResumenDiario.mockResolvedValueOnce({
      ...mockResumenDiario,
      total_egresos: '1000.00', efectivo_esperado: '108400.00', diferencia_total: '-300.00',
      por_caja_fisica: [{
        ...mockResumenDiario.por_caja_fisica[0], total_egresos: '1000.00', efectivo_esperado: '108400.00', diferencia_total: '-300.00',
        cajas: [
          { caja_id: 'caja-1', cashier_user_id: 'u-ana', status: 'open', total_egresos: '1000.00', efectivo_esperado: '58400.00', monto_cierre_declarado: null, diferencia: null },
          { caja_id: 'caja-2', cashier_user_id: 'u-beto', status: 'closed', total_egresos: '0.00', efectivo_esperado: '50000.00', monto_cierre_declarado: '49700.00', diferencia: '-300.00' },
          { caja_id: 'caja-3', cashier_user_id: 'u-beto', status: 'closed', total_egresos: '0.00', efectivo_esperado: '0.00', monto_cierre_declarado: null, diferencia: null },
        ],
      }],
    })
    renderAdmin('ventas')

    const resumen = (await screen.findByRole('heading', { name: 'Resumen del día' })).closest('article')
    expect(within(resumen).getByTestId('egresos-dia')).toHaveTextContent('$1.000')
    expect(within(resumen).getByTestId('efectivo-esperado-dia')).toHaveTextContent('$108.400')
    expect(within(resumen).getByTestId('diferencia-dia')).toHaveTextContent('Faltan $300')
    const turnos = within(resumen).getByRole('list', { name: 'Turnos del día' })
    const filas = within(turnos).getAllByRole('listitem')
    expect(filas).toHaveLength(3)
    expect(filas[1]).toHaveAttribute('data-diferencia', 'si')
    expect(filas[1]).toHaveTextContent('Contado $49.700 · Faltan $300')
    expect(filas[0]).toHaveTextContent('Sin cerrar')
    expect(filas[2]).toHaveTextContent('Sin arqueo')
  })

  it('sin arqueos del día, la diferencia dice «Sin arqueo»', async () => {
    renderAdmin('ventas')
    const resumen = (await screen.findByRole('heading', { name: 'Resumen del día' })).closest('article')
    expect(within(resumen).getByTestId('diferencia-dia')).toHaveTextContent('Sin arqueo')
  })

  it('avisa que no se abrió ningún turno solo cuando de verdad no hay turnos del día', async () => {
    getResumenDiario.mockResolvedValueOnce({
      business_date: '2026-09-26',
      monto_apertura_total: '0.00',
      total_ingresos: '0.00',
      total_esperado: '0.00',
      por_caja_fisica: [],
    })
    renderAdmin('ventas')

    const resumen = (await screen.findByRole('heading', { name: 'Resumen del día' })).closest('article')
    expect(within(resumen).getByText('Todavía no se abrió ningún turno de caja hoy en este local.')).toBeInTheDocument()
    expect(within(resumen).queryByText('Detalle por caja física')).not.toBeInTheDocument()
  })

  it('si no se puede consultar el estado de MercadoPago, no se afirma que la caja está sin vincular', async () => {
    getCajasFisicasByLocal.mockResolvedValueOnce([
      { id: 'cf-1', name: 'Caja principal', is_active: true, mp: null, mpDisponible: false },
    ])
    renderAdmin('flujo-caja')

    const panel = (await screen.findByRole('heading', { name: 'Cajas físicas' })).closest('article')
    expect(within(panel).getByText('Estado no disponible')).toBeInTheDocument()
    expect(within(panel).queryByText('Sin vincular')).not.toBeInTheDocument()
    // Y la pantalla lo dice, en vez de dejarlo en silencio.
    expect(within(panel).getByText(/No se pudo consultar el estado de MercadoPago/i)).toBeInTheDocument()
  })

  it('con el estado disponible, la columna refleja la vinculación real de cada caja', async () => {
    renderAdmin('flujo-caja')

    const panel = (await screen.findByRole('heading', { name: 'Cajas físicas' })).closest('article')
    expect(within(panel).getByText('Sin vincular')).toBeInTheDocument()
    expect(within(panel).getByText('Vinculada')).toBeInTheDocument()
    expect(within(panel).getByText('PAX-123')).toBeInTheDocument()
    expect(within(panel).queryByText('Estado no disponible')).not.toBeInTheDocument()
  })

  it('el panel de cajas físicas ofrece crearlas y renombrarlas', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja')

    const panel = (await screen.findByRole('heading', { name: 'Cajas físicas' })).closest('article')
    expect(within(panel).getByRole('button', { name: '+ Nueva caja física' })).toBeInTheDocument()
    expect(within(panel).getAllByRole('button', { name: 'Editar' })).toHaveLength(mockCajasFisicas.length)

    await user.click(within(panel).getByRole('button', { name: '+ Nueva caja física' }))
    expect(await screen.findByText('modal de caja física')).toBeInTheDocument()
  })

  it.each(['Empleado', 'Cajero'])('%s no ve el panel de cajas físicas', async (rol) => {
    renderAdmin('flujo-caja', rol)

    // La sección sigue funcionando: lo que desaparece es el panel supervisorio.
    expect(await screen.findByRole('heading', { name: 'Turnos de caja' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Cajas físicas' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Nueva caja física' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Desactivar' })).not.toBeInTheDocument()
    expect(screen.queryByText(/estado de MercadoPago/i)).not.toBeInTheDocument()
  })

  it('a un empleado no se le piden las cajas físicas: el backend le responde 403', async () => {
    renderAdmin('flujo-caja', 'Empleado')

    await waitFor(() => expect(getCajasByLocal).toHaveBeenCalled())
    expect(getCajasFisicasByLocal).not.toHaveBeenCalled()
  })

  it.each(['Admin', 'Admin Negocio', 'Superadmin'])('%s sigue viendo y gestionando las cajas físicas', async (rol) => {
    renderAdmin('flujo-caja', rol)

    const panel = (await screen.findByRole('heading', { name: 'Cajas físicas' })).closest('article')
    expect(within(panel).getByText('Caja principal')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: '+ Nueva caja física' })).toBeInTheDocument()
    await waitFor(() => expect(getCajasFisicasByLocal).toHaveBeenCalledWith('loc-1'))
  })

  it('Caja y turnos muestra ingresos del mes y turnos abiertos, sin gastos ni flujo neto', async () => {
    renderAdmin('flujo-caja')

    const cajasCard = (await screen.findByText('Turnos Abiertos')).closest('article')
    expect(within(cajasCard).getByText('1')).toBeInTheDocument()
    expect(within(cajasCard).getByText('De 2 registrados')).toBeInTheDocument()
    expect(screen.getByText('Ingresos del Mes')).toBeInTheDocument()
    expect(screen.queryByText('Total Gastos')).not.toBeInTheDocument()
    expect(screen.queryByText('Flujo Neto')).not.toBeInTheDocument()
    expect(getCajasByLocal).toHaveBeenCalledWith('loc-1', 'test-token')
  })

  it('la boleta de cada venta se ve desde la página de detalle de órdenes', async () => {
    const user = userEvent.setup()
    renderAdmin('ventas')

    await user.click(await screen.findByRole('button', { name: 'Cargar detalle de órdenes' }))
    const botones = await screen.findAllByRole('button', { name: 'Boleta' })
    expect(botones).toHaveLength(mockOrders.length)

    await user.click(botones[0])
    expect(await screen.findByText('ticket de boleta')).toBeInTheDocument()
  })

  // «Caja» significaba dos cosas en la misma pantalla: el turno que se abre y
  // cierra cada día, y el mueble donde está la terminal. Vocabulario fijado:
  // "turno de caja" y "caja física".
  it('nombra el turno como turno y el mueble como caja física, sin usar "caja" a secas', async () => {
    renderAdmin('flujo-caja')

    expect(await screen.findByRole('heading', { name: 'Turnos de caja' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Cajas físicas' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ Abrir turno de caja' })).toBeInTheDocument()
    expect(screen.getByText('Turnos Abiertos')).toBeInTheDocument()

    // Los nombres viejos, que se leían como si fueran el mismo concepto.
    expect(screen.queryByRole('heading', { name: 'Cajas del Local' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Nueva Caja' })).not.toBeInTheDocument()
    expect(screen.queryByText('Cajas Abiertas')).not.toBeInTheDocument()

    // El turno es masculino: el estado de la tabla concuerda.
    const panelTurnos = screen.getByRole('heading', { name: 'Turnos de caja' }).closest('article')
    expect(within(panelTurnos).getByText('Abierto')).toBeInTheDocument()
    expect(within(panelTurnos).getByText('Cerrado')).toBeInTheDocument()
  })

  it('explica en pantalla la diferencia entre turno de caja y caja física', async () => {
    renderAdmin('flujo-caja')

    expect(await screen.findByText(/Turno de caja:/)).toBeInTheDocument()
    expect(screen.getByText(/se abre y se cierra cada día/)).toBeInTheDocument()
    expect(screen.getByText(/Caja física:/)).toBeInTheDocument()
    expect(screen.getByText(/el puesto donde está la terminal/)).toBeInTheDocument()
  })

  it('el formulario de apertura pide la caja física y un solo campo de texto: "Monto de apertura"', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))

    expect(await screen.findByRole('heading', { name: 'Abrir turno de caja' })).toBeInTheDocument()
    expect(await screen.findByLabelText('Caja física')).toBeInTheDocument()
    // El único campo de texto es el monto, con el total escrito a mano.
    const campos = screen.getAllByRole('textbox')
    expect(campos).toHaveLength(1)
    expect(campos[0]).toBe(screen.getByLabelText('Monto de apertura'))
    // Ya no se cuenta por billetes y monedas.
    expect(screen.queryByRole('region', { name: 'Billetes' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Monedas' })).not.toBeInTheDocument()
    expect(screen.queryByText('Total en efectivo')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Cantidad de billetes/)).not.toBeInTheDocument()
    expect(screen.queryByText(/con efectivo|sin efectivo/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir turno' })).toBeInTheDocument()
    // El turno no tiene nombre en el modelo: pedirlo era pedir un dato que se descartaba.
    expect(screen.queryByPlaceholderText('Ej: Turno mañana')).not.toBeInTheDocument()
  })

  it('abre el turno sobre la caja física elegida con el monto escrito', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))
    await user.selectOptions(await screen.findByLabelText('Caja física'), 'cf-2')
    await user.type(screen.getByLabelText('Monto de apertura'), '45500')
    await user.click(screen.getByRole('button', { name: 'Abrir turno' }))

    // El contrato del backend (ticket #40): la caja física, no el local.
    await waitFor(() => expect(createCaja).toHaveBeenCalledWith({
      caja_fisica_id: 'cf-2',
      monto_apertura: 45500,
    }))
  })

  it('el monto se entiende con puntos de miles o signo peso', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))
    await user.selectOptions(await screen.findByLabelText('Caja física'), 'cf-1')
    await user.type(screen.getByLabelText('Monto de apertura'), '$50.000')
    await user.click(screen.getByRole('button', { name: 'Abrir turno' }))

    await waitFor(() => expect(createCaja).toHaveBeenCalledWith({ caja_fisica_id: 'cf-1', monto_apertura: 50000 }))
  })

  it('la apertura manda solo el total, sin desglose de billetes', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))
    await user.selectOptions(await screen.findByLabelText('Caja física'), 'cf-1')
    await user.type(screen.getByLabelText('Monto de apertura'), '31500')
    await user.click(screen.getByRole('button', { name: 'Abrir turno' }))

    await waitFor(() => expect(createCaja).toHaveBeenCalledWith({ caja_fisica_id: 'cf-1', monto_apertura: 31500 }))
    expect(createCaja.mock.calls[0][0]).not.toHaveProperty('apertura_desglose')
  })

  it('T-55: al abrir muestra lo que quedó en la caja al cerrar su último turno y lo compara con el monto', async () => {
    const user = userEvent.setup()
    getCajasByLocal.mockResolvedValueOnce([...mockCajas, {
      id: 'caja-0', status: 'closed', is_active: false, caja_fisica_id: 'cf-2', cashier_user_id: 'u-beto',
      business_date: '2026-10-16', closed_at: '2026-10-16T23:00:00Z', monto_cierre_declarado: '48200.00',
    }])
    renderAdmin('flujo-caja')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))
    // Sin caja elegida no hay con qué comparar; una caja que nunca se contó tampoco.
    expect(screen.queryByTestId('quedo-en-la-caja')).not.toBeInTheDocument()
    await user.selectOptions(await screen.findByLabelText('Caja física'), 'cf-1')
    expect(screen.queryByTestId('quedo-en-la-caja')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Caja física'), 'cf-2')
    const nota = screen.getByRole('note', { name: 'Lo que quedó en la caja al cerrar' })
    expect(nota).toHaveTextContent('Al cerrar el turno del 16/10/2026 quedaron $48.200 en esta caja')
    expect(screen.queryByTestId('apertura-vs-cierre')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Monto de apertura'), '48000')
    expect(screen.getByTestId('apertura-vs-cierre')).toHaveTextContent('Faltan $200 respecto de lo que quedó')

    await user.clear(screen.getByLabelText('Monto de apertura'))
    await user.type(screen.getByLabelText('Monto de apertura'), '48500')
    expect(screen.getByTestId('apertura-vs-cierre')).toHaveTextContent('Sobran $300 respecto de lo que quedó')

    await user.click(within(nota).getByRole('button', { name: 'Usar este monto' }))
    expect(screen.getByLabelText('Monto de apertura')).toHaveValue('48200')
    expect(screen.getByTestId('apertura-vs-cierre')).toHaveTextContent('Cuadra con lo que quedó')
    expect(within(nota).queryByRole('button', { name: 'Usar este monto' })).not.toBeInTheDocument()

    // Es un aviso: no impide abrir con otro monto.
    await user.clear(screen.getByLabelText('Monto de apertura'))
    await user.type(screen.getByLabelText('Monto de apertura'), '40000')
    await user.click(screen.getByRole('button', { name: 'Abrir turno' }))
    await waitFor(() => expect(createCaja).toHaveBeenCalledWith({ caja_fisica_id: 'cf-2', monto_apertura: 40000 }))
  })

  it('sin monto escrito pide confirmar antes de abrir en $0', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))
    await user.selectOptions(await screen.findByLabelText('Caja física'), 'cf-1')
    await user.click(screen.getByRole('button', { name: 'Abrir turno' }))

    expect(screen.getByRole('alertdialog', { name: '¿Abrir la caja sin efectivo?' })).toBeInTheDocument()
    expect(createCaja).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Sí, abrir sin efectivo' }))
    await waitFor(() => expect(createCaja).toHaveBeenCalledWith({ caja_fisica_id: 'cf-1', monto_apertura: 0 }))
  })

  it('"Volver al monto" cierra la confirmación sin abrir, y escribir un monto la quita', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))
    await user.selectOptions(await screen.findByLabelText('Caja física'), 'cf-1')
    await user.click(screen.getByRole('button', { name: 'Abrir turno' }))
    await user.click(screen.getByRole('button', { name: 'Volver al monto' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Abrir turno' }))
    await user.type(screen.getByLabelText('Monto de apertura'), '1000')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(createCaja).not.toHaveBeenCalled()
  })

  it('un segundo turno del día en la misma caja física se explica en castellano', async () => {
    createCaja.mockRejectedValueOnce(new Error('409: Ya existe una caja abierta hoy para este cajero en esta caja física'))
    const user = userEvent.setup()
    renderAdmin('flujo-caja')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))
    await user.selectOptions(await screen.findByLabelText('Caja física'), 'cf-1')
    await user.type(screen.getByLabelText('Monto de apertura'), '1000')
    await user.click(screen.getByRole('button', { name: 'Abrir turno' }))

    expect(await screen.findByText(/ya tienes un turno abierto hoy en esa caja física/i)).toBeInTheDocument()
    expect(screen.queryByText(/^409/)).not.toBeInTheDocument()
  })

  it('sin cajas físicas explica por qué no se puede abrir un turno y ofrece crearla', async () => {
    listarCajasFisicas.mockResolvedValueOnce([])
    const user = userEvent.setup()
    renderAdmin('flujo-caja')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))

    expect(await screen.findByText(/todavía no tiene ninguna caja física registrada/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Crear caja física' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Monto de apertura')).not.toBeInTheDocument()
    expect(createCaja).not.toHaveBeenCalled()
  })

  it('a un empleado sin cajas físicas se le dice a quién pedírsela, sin ofrecerle crearla', async () => {
    listarCajasFisicas.mockResolvedValueOnce([])
    const user = userEvent.setup()
    renderAdmin('flujo-caja', 'Empleado')

    await user.click(await screen.findByRole('button', { name: '+ Abrir turno de caja' }))

    expect(await screen.findByText(/pídele a un administrador/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Crear caja física' })).not.toBeInTheDocument()
  })

  it('la tabla de turnos dice sobre qué caja física se abrió cada uno', async () => {
    renderAdmin('flujo-caja')

    const panel = (await screen.findByRole('heading', { name: 'Turnos de caja' })).closest('article')
    expect(within(panel).getByText('Caja principal')).toBeInTheDocument()
  })

  it.each(['Admin', 'Admin Negocio'])('%s ve de quién es cada turno y lo filtra por vendedor y fecha', async (rol) => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja', rol)

    const panel = (await screen.findByRole('heading', { name: 'Turnos de caja' })).closest('article')
    const tabla = () => within(panel).getByRole('table')
    const filas = () => within(tabla()).getAllByRole('row').slice(1)
    expect(await within(tabla()).findByText('Ana Rojas')).toBeInTheDocument()
    expect(within(tabla()).getByText('Beto Soto')).toBeInTheDocument()
    expect(filas()).toHaveLength(2)

    // A-01: con filtros, la lista la entrega el servidor (GET /cajas con los parámetros).
    apiRequest.mockImplementation(async (path) => {
      if (!String(path).startsWith('/cajas?')) return []
      const q = new URLSearchParams(String(path).split('?')[1])
      return mockCajas.filter((c) => (!q.get('cashier_user_id') || c.cashier_user_id === q.get('cashier_user_id'))
        && (!q.get('business_date') || c.business_date === q.get('business_date')))
    })
    try {
      await user.selectOptions(within(panel).getByLabelText('Vendedor'), 'u-beto')
      await waitFor(() => expect(filas()).toHaveLength(1))
      expect(within(filas()[0]).getByText('Beto Soto')).toBeInTheDocument()
      expect(apiRequest).toHaveBeenCalledWith('/cajas?local_id=loc-1&cashier_user_id=u-beto')

      await user.selectOptions(within(panel).getByLabelText('Vendedor'), '')
      await user.type(within(panel).getByLabelText('Fecha'), '2026-09-13')
      await waitFor(() => expect(within(filas()[0]).getByText('Ana Rojas')).toBeInTheDocument())
      expect(filas()).toHaveLength(1)
      expect(apiRequest).toHaveBeenCalledWith('/cajas?local_id=loc-1&business_date=2026-09-13')
    } finally {
      apiRequest.mockImplementation(() => Promise.resolve([]))
    }
  })

  it('al abrir un turno ve su resumen: ventas, ingresos, egresos y el arqueo para cerrarlo', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja', 'Admin')

    const panel = (await screen.findByRole('heading', { name: 'Turnos de caja' })).closest('article')
    const filaAna = (await within(within(panel).getByRole('table')).findByText('Ana Rojas')).closest('tr')
    await user.click(within(filaAna).getByRole('button', { name: 'Ver resumen' }))

    // El panel lateral: lo que rodea al título del resumen.
    const lateral = (await screen.findByRole('heading', { name: 'Resumen del turno' })).closest('.fixed')
    expect(within(lateral).getByText(/Ana Rojas · 13\/09\/2026 · Abierto/)).toBeInTheDocument()
    for (const cifra of ['Ventas', 'Ingresos', 'Egresos', 'Apertura', 'Total esperado']) {
      expect(await within(lateral).findByText(cifra)).toBeInTheDocument()
    }
    expect(within(lateral).getByRole('button', { name: /Cerrar turno \(arqueo del día\)/ })).toBeInTheDocument()
  })

  it('T-56: en un turno abierto el encargado ve «Registrar movimiento»', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja', 'Admin')
    const panel = (await screen.findByRole('heading', { name: 'Turnos de caja' })).closest('article')
    const filaAna = (await within(within(panel).getByRole('table')).findByText('Ana Rojas')).closest('tr')
    await user.click(within(filaAna).getByRole('button', { name: 'Ver resumen' }))
    const lateral = (await screen.findByRole('heading', { name: 'Resumen del turno' })).closest('.fixed')
    await user.click(within(lateral).getByRole('button', { name: 'Registrar movimiento' }))
    expect(within(lateral).getByRole('form', { name: 'Registrar movimiento' })).toBeInTheDocument()
  })

  it('T-55: «Cerrar turno» de una caja física pide contar billetes y monedas y lleva a registrar un retiro antes', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja', 'Admin')
    const panel = (await screen.findByRole('heading', { name: 'Turnos de caja' })).closest('article')
    const filaAna = (await within(within(panel).getByRole('table')).findByText('Ana Rojas')).closest('tr')
    await user.click(within(filaAna).getByRole('button', { name: 'Ver resumen' }))
    const lateral = (await screen.findByRole('heading', { name: 'Resumen del turno' })).closest('.fixed')
    await user.click(within(lateral).getByRole('button', { name: /Cerrar turno \(arqueo del día\)/ }))

    expect(await within(lateral).findByLabelText('Cantidad de billetes de $20.000')).toBeInTheDocument()
    expect(within(lateral).getByRole('region', { name: 'Resumen del cierre' })).toBeInTheDocument()

    // El retiro cambia lo esperado: se registra antes de contar.
    await user.click(within(lateral).getByRole('button', { name: 'Registrar un retiro' }))
    expect(within(lateral).getByRole('form', { name: 'Registrar movimiento' })).toBeInTheDocument()
    expect(within(lateral).queryByLabelText('Cantidad de billetes de $20.000')).not.toBeInTheDocument()
    expect(within(lateral).getByRole('button', { name: /Cerrar turno \(arqueo del día\)/ })).toBeInTheDocument()
  })

  it('T-55: la caja digital se cierra sin conteo de efectivo', async () => {
    const user = userEvent.setup()
    getCajasFisicasByLocal.mockResolvedValueOnce([{ ...mockCajasFisicas[0], tipo: 'digital' }, mockCajasFisicas[1]])
    renderAdmin('flujo-caja', 'Admin')
    const panel = (await screen.findByRole('heading', { name: 'Turnos de caja' })).closest('article')
    const filaAna = (await within(within(panel).getByRole('table')).findByText('Ana Rojas')).closest('tr')
    await user.click(within(filaAna).getByRole('button', { name: 'Ver resumen' }))
    const lateral = (await screen.findByRole('heading', { name: 'Resumen del turno' })).closest('.fixed')
    await user.click(within(lateral).getByRole('button', { name: /Cerrar turno \(arqueo del día\)/ }))

    expect(await within(lateral).findByText(/Esta caja es digital: no hay efectivo que contar/)).toBeInTheDocument()
    expect(within(lateral).queryByLabelText('Cantidad de billetes de $20.000')).not.toBeInTheDocument()
  })

  it('A-03: en restaurante el administrador no ve «Abrir turno de caja»; el dueño sí', async () => {
    render(
      <AuthProvider user={{ id: 'u-1', local_sales_model: 'RESTAURANT' }} userRole="Admin" logout={() => {}}>
        <MemoryRouter initialEntries={['/local/loc-1/administrativo/flujo-caja']}>
          <Routes><Route path="/local/:localId/administrativo/:sectionId?" element={<AdministrativeModule />} /></Routes>
        </MemoryRouter>
      </AuthProvider>,
    )
    await screen.findByRole('heading', { name: 'Turnos de caja' })
    expect(screen.queryByRole('button', { name: /Abrir turno de caja/ })).not.toBeInTheDocument()
  })

  it('A-03: en al paso el administrador sí abre turno', async () => {
    render(
      <AuthProvider user={{ id: 'u-1', local_sales_model: 'AL_PASO' }} userRole="Admin" logout={() => {}}>
        <MemoryRouter initialEntries={['/local/loc-1/administrativo/flujo-caja']}>
          <Routes><Route path="/local/:localId/administrativo/:sectionId?" element={<AdministrativeModule />} /></Routes>
        </MemoryRouter>
      </AuthProvider>,
    )
    expect(await screen.findByRole('button', { name: /Abrir turno de caja/ })).toBeInTheDocument()
  })

  it('si no se pueden leer los nombres, la tabla igual distingue a cada vendedor', async () => {
    listUsers.mockRejectedValueOnce(new Error('403'))
    renderAdmin('flujo-caja', 'Admin')

    const panel = (await screen.findByRole('heading', { name: 'Turnos de caja' })).closest('article')
    expect(await within(within(panel).getByRole('table')).findByText('Usuario u-ana')).toBeInTheDocument()
  })

})

describe('AdministrativeModule · desactivar y eliminar cajas físicas (T-75)', () => {
  const panelCajas = async () => (await screen.findByRole('heading', { name: 'Cajas físicas' })).closest('article')

  it('una caja activa se desactiva con confirmación (PATCH is_active=false) y la lista se recarga', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja')
    const panel = await panelCajas()
    const fila = within(panel).getByText('Caja principal').closest('tr')
    await user.click(within(fila).getByRole('button', { name: 'Desactivar' }))

    const dialogo = await screen.findByRole('dialog', { name: 'Desactivar caja física' })
    expect(within(dialogo).getByText(/Deja de ofrecerse al abrir turnos/)).toBeInTheDocument()
    const llamadasAntes = getCajasFisicasByLocal.mock.calls.length
    await user.click(within(dialogo).getByRole('button', { name: 'Desactivar' }))

    expect(cambiarEstadoCajaFisica).toHaveBeenCalledWith('cf-1', false)
    await waitFor(() => expect(getCajasFisicasByLocal.mock.calls.length).toBeGreaterThan(llamadasAntes))
  })

  it('una desactivada se marca y ofrece reactivar o eliminar (no vincular MercadoPago)', async () => {
    getCajasFisicasByLocal.mockResolvedValueOnce([
      { id: 'cf-9', name: 'Caja vieja', is_active: false, mp: null, mpDisponible: true },
    ])
    renderAdmin('flujo-caja')
    const panel = await panelCajas()
    const fila = within(panel).getByText('Caja vieja').closest('tr')
    expect(within(fila).getByText('Desactivada')).toBeInTheDocument()
    expect(within(fila).getByRole('button', { name: 'Reactivar' })).toBeInTheDocument()
    expect(within(fila).getByRole('button', { name: 'Eliminar' })).toBeInTheDocument()
    expect(within(fila).queryByRole('button', { name: 'Desactivar' })).not.toBeInTheDocument()
    expect(within(fila).queryByRole('button', { name: /Vincular/ })).not.toBeInTheDocument()
  })

  it('eliminar una con turnos históricos muestra el motivo del backend y la caja sigue', async () => {
    getCajasFisicasByLocal.mockResolvedValueOnce([
      { id: 'cf-9', name: 'Caja vieja', is_active: false, mp: null, mpDisponible: true },
    ])
    eliminarCajaFisica.mockRejectedValueOnce(new Error('400: Esta caja física tiene turnos históricos -- no se puede borrar de forma permanente sin perder ese historial. Queda desactivada (archivada).'))
    const user = userEvent.setup()
    renderAdmin('flujo-caja')
    const panel = await panelCajas()
    await user.click(within(within(panel).getByText('Caja vieja').closest('tr')).getByRole('button', { name: 'Eliminar' }))

    const dialogo = await screen.findByRole('dialog', { name: 'Eliminar caja física' })
    await user.click(within(dialogo).getByRole('button', { name: 'Eliminar para siempre' }))

    expect(eliminarCajaFisica).toHaveBeenCalledWith('cf-9')
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Esta caja física tiene turnos históricos')
    expect(within(panel).getByText('Caja vieja')).toBeInTheDocument()
  })
})

describe('AdministrativeModule · la caja física manda (#133)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    V2_FEATURES.cajaFisicaManda = true
    getCajasFisicasByLocal.mockResolvedValue([
      { ...mockCajasFisicas[0], tipo: 'digital', abierta: true, apertura_actual: { id: 'ap-hoy', abierta_at: '2026-10-21T12:00:00Z', abierta_por_email: 'encargado@demo', monto_apertura: '50000.00' } },
      { ...mockCajasFisicas[1], tipo: 'fisica', abierta: false, ultimo_cierre: null },
    ])
    getCajasByLocal.mockResolvedValue([{ ...mockCajas[0], apertura_id: 'ap-hoy' }, mockCajas[1]])
  })
  afterEach(() => { V2_FEATURES.cajaFisicaManda = false; getCajasByLocal.mockImplementation(() => Promise.resolve(mockCajas)) })

  it('#162: «Hoy» cuenta solo los turnos de la apertura actual y muestra aparte los viejos sin cerrar', async () => {
    getCajasByLocal.mockResolvedValue([
      { ...mockCajas[0], apertura_id: 'ap-hoy' },
      { id: 'viejo-1', caja_fisica_id: 'cf-1', cashier_user_id: 'u-beto', business_date: '2026-10-14', is_active: true, apertura_id: 'ap-14oct' },
      { id: 'viejo-2', caja_fisica_id: 'cf-2', cashier_user_id: 'u-beto', business_date: '2026-10-15', is_active: true, apertura_id: 'ap-15oct' },
    ])
    renderAdmin('flujo-caja', 'Admin')
    const kpi = (await screen.findByText('Turnos Abiertos')).closest('article')
    expect(within(kpi).getByText('1')).toBeInTheDocument()
    expect(within(kpi).getByText('Y 2 de días anteriores sin cerrar')).toBeInTheDocument()
    const caja = within(screen.getByRole('list', { name: 'Cajas del local' })).getAllByRole('listitem')[0]
    expect(caja).toHaveTextContent('1 persona')
    const trabajando = screen.getByRole('heading', { name: 'Quién está trabajando' }).closest('article')
    expect(within(trabajando).getAllByRole('row')).toHaveLength(2)
    const viejos = screen.getByRole('heading', { name: 'Turnos viejos sin cerrar' }).closest('article')
    expect(within(viejos).getAllByRole('row')).toHaveLength(3)
  })

  it('#162: sin turnos viejos abiertos no aparece el aviso', async () => {
    renderAdmin('flujo-caja', 'Admin')
    expect(await screen.findByRole('heading', { name: 'Quién está trabajando' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Turnos viejos sin cerrar' })).not.toBeInTheDocument()
  })

  it('el encargado ve «La caja del día» y las máquinas; ya no abre un turno con plata ni ve el tipo digital', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja', 'Admin')
    const panel = (await screen.findByRole('heading', { name: 'La caja del día' })).closest('article')
    const [principal, terraza] = within(within(panel).getByRole('list', { name: 'Cajas del local' })).getAllByRole('listitem')
    expect(principal).toHaveTextContent('Abierta')
    expect(within(principal).getByRole('button', { name: 'Cerrar Caja principal' })).toBeInTheDocument()
    expect(within(terraza).getByRole('button', { name: 'Abrir Caja terraza' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Abrir turno de caja' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Cajas y máquinas' }))
    expect(await screen.findByRole('heading', { name: 'Máquinas POS' })).toBeInTheDocument()
    const fisicas = screen.getByRole('heading', { name: 'Cajas físicas' }).closest('article')
    expect(within(fisicas).queryByText('Digital')).not.toBeInTheDocument()
  })

  it('Caja y turnos va en partes: Hoy, Historial y Cajas y máquinas', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja', 'Admin')
    // Hoy: las cajas, quién está trabajando y cuántas cajas hay abiertas.
    expect(await screen.findByRole('tab', { name: /Hoy.*1 abierta/, selected: true })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'La caja del día' })).toBeInTheDocument()
    const trabajando = screen.getByRole('heading', { name: 'Quién está trabajando' }).closest('article')
    expect(within(trabajando).getByRole('table')).toBeInTheDocument()
    expect(within((await screen.findByText('Cajas abiertas')).closest('article')).getByText('1 de 2')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Turnos de caja' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Cajas físicas' })).not.toBeInTheDocument()
    // Historial: las aperturas y los turnos.
    await user.click(screen.getByRole('tab', { name: 'Historial' }))
    expect(await screen.findByRole('heading', { name: 'Apertura de caja' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Turnos de caja' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'La caja del día' })).not.toBeInTheDocument()
  })

  it('con la caja física mandando, el resumen del día se ve en Ventas', async () => {
    renderAdmin('ventas', 'Admin')
    expect(await screen.findByRole('heading', { name: 'Resumen del día' })).toBeInTheDocument()
    expect(getResumenDiario).not.toHaveBeenCalled()
  })

  it('el turno ya no se cuenta ni registra movimientos: se cierra con su caja', async () => {
    const user = userEvent.setup()
    renderAdmin('flujo-caja', 'Admin')
    await user.click(await screen.findByRole('tab', { name: 'Historial' }))
    const panel = (await screen.findByRole('heading', { name: 'Turnos de caja' })).closest('article')
    const filaAna = (await within(within(panel).getByRole('table')).findByText('Ana Rojas')).closest('tr')
    await user.click(within(filaAna).getByRole('button', { name: 'Ver resumen' }))
    const lateral = (await screen.findByRole('heading', { name: 'Resumen del turno' })).closest('.fixed')
    expect(within(lateral).queryByRole('button', { name: /Cerrar turno/ })).not.toBeInTheDocument()
    expect(within(lateral).queryByRole('button', { name: 'Registrar movimiento' })).not.toBeInTheDocument()
    expect(within(lateral).getByText(/se cierra con su caja física/)).toBeInTheDocument()
  })

  it('#142: al abrir una caja el mensaje verde sigue visible aunque la sección se recargue', async () => {
    apiRequest.mockImplementation(async (ruta) => (String(ruta).includes('/abrir') ? { id: 'ap-1', monto_apertura: '10000.00' } : []))
    const user = userEvent.setup()
    renderAdmin('flujo-caja', 'Admin')
    const panel = (await screen.findByRole('heading', { name: 'La caja del día' })).closest('article')
    const llamadasAntes = getCajasFisicasByLocal.mock.calls.length
    await user.click(within(panel).getByRole('button', { name: 'Abrir Caja terraza' }))
    await user.type(await screen.findByLabelText('Cantidad de billetes de $10.000'), '1')
    await user.click(screen.getByRole('button', { name: 'Abrir caja' }))
    // La sección se vuelve a pedir…
    await waitFor(() => expect(getCajasFisicasByLocal.mock.calls.length).toBeGreaterThan(llamadasAntes))
    // …y el mensaje no se pierde.
    expect(await screen.findByText('Caja terraza quedó abierta con $10.000.')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.getByText('Caja terraza quedó abierta con $10.000.')).toBeInTheDocument()
  })

  it('el trabajador no ve la caja del día', async () => {
    renderAdmin('flujo-caja', 'Empleado')
    await screen.findByRole('heading', { name: 'Turnos de caja' })
    expect(screen.queryByRole('heading', { name: 'La caja del día' })).not.toBeInTheDocument()
  })
})
