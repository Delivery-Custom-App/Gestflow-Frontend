/**
 * Auditoría B-10 y B-11, rutas del dueño:
 * - un local que no está en su lista vuelve a /admin con un aviso (antes, pantallas vacías con $0);
 * - Proveedores (apagado) y el detalle de mesa por dirección ya no abren;
 * - la venta directa solo abre en un local al paso.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { toast } from 'sonner'
import { OwnerRoutes, MENSAJE_LOCAL_AJENO } from './AuthenticatedRoutes'

const listas = vi.hoisted(() => ({ locales: [], loading: false, error: null }))

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { email: 'duenio@negocio.cl' } }) }))
vi.mock('../hooks/useLocals', () => ({ useLocals: () => listas }))
vi.mock('../components/AppShell', async () => {
  const { Outlet } = await import('react-router')
  return { default: () => <Outlet /> }
})
vi.mock('../components/LoadingPage', () => ({ default: () => <p>cargando</p> }))
vi.mock('../components/AdminDashboard', () => ({ default: () => <p>pantalla-inicio</p> }))
vi.mock('../components/LocalDashboard', () => ({ default: () => <p>pantalla-dashboard-local</p> }))
vi.mock('../components/pos/POSModule', () => ({ default: () => <p>pantalla-mesas</p> }))
vi.mock('../components/pos/VentaDirectaView', () => ({ default: () => <p>pantalla-venta-directa</p> }))
vi.mock('../components/inventory/SuppliersKpisDashboard', () => ({ default: () => <p>pantalla-proveedores</p> }))
vi.mock('../components/inventory/InventoryHub', () => ({ default: () => <p>pantalla-inventario</p> }))

const MIO = { id: 'loc-mio', sales_model: 'RESTAURANT' }
const AL_PASO = { id: 'loc-paso', sales_model: 'AL_PASO' }

const abrir = (ruta) => render(<MemoryRouter initialEntries={[ruta]}><OwnerRoutes /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(listas, { locales: [MIO, AL_PASO], loading: false, error: null })
})

describe('B-11 · el dueño solo abre sus locales', () => {
  it('su local abre normalmente', async () => {
    abrir('/local/loc-mio/dashboard')
    expect(await screen.findByText('pantalla-dashboard-local')).toBeInTheDocument()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('un local que no está en su lista vuelve al inicio con el aviso', async () => {
    abrir('/local/otro-negocio/dashboard')
    expect(await screen.findByText('pantalla-inicio')).toBeInTheDocument()
    expect(toast.error).toHaveBeenCalledWith(MENSAJE_LOCAL_AJENO)
  })

  it('si la lista de locales no se pudo cargar, no bloquea', async () => {
    Object.assign(listas, { locales: [], error: 'sin red' })
    abrir('/local/loc-mio/dashboard')
    expect(await screen.findByText('pantalla-dashboard-local')).toBeInTheDocument()
  })
})

describe('B-10 · pantallas apagadas o reemplazadas', () => {
  it('Proveedores (bandera apagada) no abre', async () => {
    abrir('/local/loc-mio/inventario/proveedores')
    expect(await screen.findByText('pantalla-inicio')).toBeInTheDocument()
    expect(screen.queryByText('pantalla-proveedores')).not.toBeInTheDocument()
  })

  it('la venta directa en un restaurante lleva a las mesas', async () => {
    abrir('/local/loc-mio/pos/venta-directa')
    expect(await screen.findByText('pantalla-mesas')).toBeInTheDocument()
  })

  it('la venta directa en un local al paso abre', async () => {
    abrir('/local/loc-paso/pos/venta-directa')
    expect(await screen.findByText('pantalla-venta-directa')).toBeInTheDocument()
  })

  it('el detalle de mesa por dirección lleva al plano', async () => {
    abrir('/local/loc-mio/pos/mesa/m-1')
    expect(await screen.findByText('pantalla-mesas')).toBeInTheDocument()
  })
})
