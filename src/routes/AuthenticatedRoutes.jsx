import { lazy, Suspense, useEffect, useMemo } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate, useParams, useLocation } from 'react-router'
import AppShell from '../components/AppShell'
import ErrorBoundary from '../components/ErrorBoundary'
import CambioContrasenaObligatorio from '../components/CambioContrasenaObligatorio'
import InicioDeTurno from '../components/turno/InicioDeTurno'
import LoadingPage from '../components/LoadingPage'
import { toast } from 'sonner'

// Carga diferida (code-splitting): cada página se compila en su propio chunk y
// se descarga solo cuando se navega a su ruta. Saca del bundle inicial el código
// pesado (recharts en dashboards/inventario, módulos admin), reduciendo el bundle
// principal y el tiempo de carga del POS (AC2, AC3).
const AdminDashboard = lazy(() => import('../components/AdminDashboard'))
const LocalDashboard = lazy(() => import('../components/LocalDashboard'))
const AdministrativeModule = lazy(() => import('../components/AdministrativeModule'))
const MisTurnos = lazy(() => import('../components/turno/MisTurnos'))
const InventoryHub = lazy(() => import('../components/inventory/InventoryHub'))
const SuppliersKpisDashboard = lazy(() => import('../components/inventory/SuppliersKpisDashboard'))
const WeeklyPurchasesPage = lazy(() => import('../components/inventory/weeklyPurchases/WeeklyPurchasesPage'))
const WeeklyPurchaseDetailPage = lazy(() => import('../components/inventory/weeklyPurchases/WeeklyPurchaseDetailPage'))
const RecipesPage = lazy(() => import('../components/inventory/recipes/RecipesPage'))
const POSModule = lazy(() => import('../components/pos/POSModule'))
const HrModule = lazy(() => import('../components/hr/HrModule'))
const ReportesPage = lazy(() => import('../components/pos/ReportesPage'))
const VentaDirectaView = lazy(() => import('../components/pos/VentaDirectaView'))
const UserManagementPage = lazy(() => import('../components/UserManagementPage'))
const UsersListPage = lazy(() => import('../components/UsersListPage'))
const MaquinasNegocioPage = lazy(() => import('../components/MaquinasNegocioPage'))
const TenantManagerPage = lazy(() => import('../components/TenantManagerPage'))
const TenantManagerDashboardPage = lazy(() => import('../components/TenantManagerDashboardPage'))
const TenantDetailPage = lazy(() => import('../components/TenantDetailPage'))
const GlobalAuditPage = lazy(() => import('../components/GlobalAuditPage'))
const AdminUsersPage = lazy(() => import('../components/AdminUsersPage'))
const ObservabilityPage = lazy(() => import('../components/ObservabilityPage'))
const ConfiguracionPage = lazy(() => import('../components/ConfiguracionPage'))
import { OnboardingProvider } from '../context/OnboardingContext'
import { WORKER_ROLES } from '../constants/roles'
import { isSuperAdminRole, isAdminNegocioRole } from '../auth/roleLabel'
import { isDirectSaleDemoUser } from '../constants/demoMode'
import { isAlPasoLocal } from '../lib/salesModel'
import { isV2FeatureEnabled } from '../lib/v2Features'
import { useAuth } from '../context/AuthContext'
import { useLocals } from '../hooks/useLocals'

function AdminLayout() {
  return <AppShell />
}

/**
 * Tipo de local. El tipo llega de /locals: hasta entonces `ready` es false y
 * `alPaso` no es confiable (un local al paso se vería como restaurante).
 */
function useLocalIsAlPaso(localId) {
  const { user } = useAuth()
  const { locales, loading } = useLocals()
  return useMemo(() => {
    if (isDirectSaleDemoUser(user?.email)) return { alPaso: true, ready: true }
    const local = locales.find((l) => String(l.id) === String(localId))
    return { alPaso: isAlPasoLocal(local), ready: local != null || !loading }
  }, [locales, loading, localId, user?.email])
}

/** Si el local es comida al paso, /pos (mesas) redirige a venta directa. */
function RestaurantPosOrRedirect() {
  const { localId } = useParams()
  const { alPaso, ready } = useLocalIsAlPaso(localId)
  if (!ready) return <LoadingPage />
  if (alPaso) return <Navigate to={`/local/${localId}/pos/venta-directa`} replace />
  return <POSModule />
}

/**
 * Vendedor: cada tipo de local tiene una sola pantalla de venta. `only` es la
 * pantalla que le corresponde; la del otro tipo redirige a la suya.
 */
function WorkerSalesModelGate({ only, children }) {
  const { localId } = useParams()
  const { alPaso, ready } = useLocalIsAlPaso(localId)
  if (!ready) return <LoadingPage />
  if (only === 'alPaso' && !alPaso) return <Navigate to={`/local/${localId}/pos`} replace />
  if (only === 'restaurant' && alPaso) return <Navigate to={`/local/${localId}/pos/venta-directa`} replace />
  return children
}

function LocalModulesHomeRedirect() {
  const { localId } = useParams()
  const { state } = useLocation()
  return <Navigate to={`/local/${localId}/dashboard`} replace state={state ?? {}} />
}

function LegacyComprasRedirect() {
  const { localId } = useParams()
  return <Navigate to={`/local/${localId}/inventario/compras-semanales`} replace />
}

/** Las direcciones de Menú y Control de stock (#174) llevan a Inventario · Productos. */
function InventarioProductosRedirect() {
  const { localId } = useParams()
  const { state } = useLocation()
  return <Navigate to={`/local/${localId}/inventario/productos`} replace state={state ?? {}} />
}

function LegacyComprasDetailRedirect() {
  const { localId, orderId } = useParams()
  return <Navigate to={`/local/${localId}/inventario/compras-semanales/${orderId}`} replace />
}

/**
 * Defense-in-depth: bloquea /local/:localId/* si no coincide con el local
 * asignado al usuario (admin/worker podían ver cualquier local cambiando la
 * URL a mano). El enforcement real depende de que Backend-V2 valide local_id
 * contra el JWT en cada endpoint — esto no reemplaza eso.
 */
export function LocalIdGuard({ assignedLocalId, children }) {
  const { localId } = useParams()
  if (String(localId) !== String(assignedLocalId)) {
    return <Navigate to="/" replace />
  }
  return children
}

export const MENSAJE_LOCAL_AJENO = 'Ese local no existe o no es tuyo'

function VolverAlInicio({ aviso }) {
  useEffect(() => { toast.error(aviso) }, [aviso])
  return <Navigate to="/admin" replace />
}

/**
 * Auditoría B-11: el dueño ve todos sus locales, pero solo los suyos. Un id escrito a mano
 * que no tiene formato de id o que no está en su lista vuelve a /admin con un aviso, en vez
 * de mostrar pantallas vacías con $0. Si la lista no se pudo cargar, no se bloquea.
 */
export function OwnerLocalGuard({ children }) {
  const { localId } = useParams()
  const { locales, loading, error } = useLocals()
  // Mientras carga la lista (sale de caché casi siempre) se muestra la pantalla: sin parpadeo al navegar.
  const esSuyo = locales.some((l) => String(l.id) === String(localId))
  if (!loading && !error && !esSuyo) return <VolverAlInicio aviso={MENSAJE_LOCAL_AJENO} />
  return children
}

/** Auditoría B-10: el detalle de mesa por dirección se reemplazó por el plano (#170). */
function MesaAlPlano() {
  const { localId } = useParams()
  return <Navigate to={`/local/${localId}/pos`} replace />
}

/** Rutas compartidas de local (inventario, POS, admin, dashboard) */
/** Devuelve los <Route> de local (React Router exige <Route> como hijos directos: no es un componente). */
/** `guarded`: true para roles limitados a un solo local (admin) — owner ve todos, no se pasa. */
function localRoutes(assignedLocalId, guarded = false) {
  const wrap = (element) =>
    guarded
      ? <LocalIdGuard assignedLocalId={assignedLocalId}>{element}</LocalIdGuard>
      : <OwnerLocalGuard>{element}</OwnerLocalGuard>

  return (
    <>
      {/* #174: Inventario es una sola sección (Resumen · Productos · Platos preparados). Menú y Control de stock llevan a Productos. */}
      <Route path="/local/:localId/inventario/productos" element={wrap(<InventoryHub />)} />
      <Route path="/local/:localId/inventario/platos" element={wrap(<InventoryHub />)} />
      <Route path="/local/:localId/inventario/stock" element={wrap(<InventarioProductosRedirect />)} />
      <Route path="/local/:localId/inventario/stock-control" element={wrap(<InventarioProductosRedirect />)} />
      {/* Recetas y Cocina apagadas (`recipes`, `kitchenView`): sin la ruta, la dirección cae en el `*` de cada rol. */}
      {isV2FeatureEnabled('recipes') && <Route path="/local/:localId/inventario/recipes" element={wrap(<RecipesPage />)} />}
      {/* #165: Compras semanales apagadas (`weeklyPurchases`): sus rutas /weekly-purchase-orders no existen en Backend V2.
          Sin la ruta, la dirección cae en el `*` de cada rol en vez de abrir una pantalla que da 404. */}
      {isV2FeatureEnabled('weeklyPurchases') && (
        <>
          <Route path="/local/:localId/inventario/compras-semanales/:orderId" element={wrap(<WeeklyPurchaseDetailPage />)} />
          <Route path="/local/:localId/inventario/compras-semanales" element={wrap(<WeeklyPurchasesPage />)} />
          <Route path="/local/:localId/inventario/proveedores/compras-semanales/:orderId" element={wrap(<LegacyComprasDetailRedirect />)} />
          <Route path="/local/:localId/inventario/proveedores/compras-semanales" element={wrap(<LegacyComprasRedirect />)} />
        </>
      )}
      {isV2FeatureEnabled('suppliers') && <Route path="/local/:localId/inventario/proveedores" element={wrap(<SuppliersKpisDashboard />)} />}
      <Route path="/local/:localId/inventario" element={wrap(<InventoryHub />)} />
      <Route path="/local/:localId/administrativo/:sectionId?" element={wrap(<AdministrativeModule />)} />
      {/* Usuarios de un local sin salir de él (el encargado, solo el suyo: LocalIdGuard). */}
      <Route path="/local/:localId/usuarios" element={wrap(<UsersListPage />)} />
      {/* RRHH apagado con `hrModule`: sin la ruta, la dirección cae en el `*` de cada rol. */}
      {isV2FeatureEnabled('hrModule') && <Route path="/local/:localId/rrhh" element={wrap(<HrModule />)} />}
      <Route path="/local/:localId/pos" element={wrap(<RestaurantPosOrRedirect />)} />
      {isV2FeatureEnabled('kitchenView') && <Route path="/local/:localId/pos/cocina" element={wrap(<POSModule />)} />}
      <Route path="/local/:localId/pos/reportes" element={wrap(<ReportesPage />)} />
      <Route path="/local/:localId/pos/mesa/:mesaId" element={wrap(<MesaAlPlano />)} />
      <Route path="/local/:localId/pos/venta-directa" element={wrap(<WorkerSalesModelGate only="alPaso"><VentaDirectaView /></WorkerSalesModelGate>)} />
      <Route path="/local/:localId/dashboard" element={wrap(<LocalDashboard />)} />
      <Route path="/local/:localId" element={wrap(<LocalModulesHomeRedirect />)} />
    </>
  )
}

/** SUPERADMIN: solo plataforma (gestor) — sin locales operativos */
function SuperadminRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route path="/" element={<Navigate to="/gestor" replace />} />
        <Route path="/gestor" element={<TenantManagerPage />} />
        <Route path="/gestor/resumen" element={<TenantManagerDashboardPage />} />
        <Route path="/gestor/negocios/:businessId" element={<TenantDetailPage />} />
        <Route path="/gestor/auditoria" element={<GlobalAuditPage />} />
        <Route path="/gestor/usuarios" element={<AdminUsersPage />} />
        <Route path="/gestor/observabilidad" element={<ObservabilityPage />} />
        <Route path="/configuracion" element={<ConfiguracionPage />} />
        <Route path="*" element={<Navigate to="/gestor" replace />} />
      </Route>
    </Routes>
  )
}

/** ADMIN_NEGOCIO (dueño de franquicia): Tus Locales + Usuarios + todos sus locales */
export function OwnerRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route path="/" element={<Navigate to="/admin" replace />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/usuarios" element={<UsersListPage />} />
        <Route path="/usuarios/crear" element={<UserManagementPage />} />
        {/* T-44: las máquinas POS de todo el negocio (solo el dueño). */}
        <Route path="/maquinas" element={<MaquinasNegocioPage />} />
        <Route path="/configuracion" element={<ConfiguracionPage />} />
        {localRoutes()}
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  )
}

/**
 * ADMIN (encargado): acceso solo a SU local. Ve a los usuarios de su local
 * (`/usuarios` lo lleva a los de su local) pero no crea usuarios: el backend
 * se lo rechaza, así que `/usuarios/crear` sigue cerrado.
 */
export function AdminRoutes({ assignedLocalId }) {
  // Si tiene local asignado, home es ese local; si no, muestra selector vacío
  const home = assignedLocalId
    ? `/local/${assignedLocalId}/dashboard`
    : '/admin'
  const usuariosDeSuLocal = assignedLocalId ? `/local/${assignedLocalId}/usuarios` : home

  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route path="/" element={<Navigate to={home} replace />} />
        {/* /admin redirige siempre a su local */}
        <Route path="/admin" element={<Navigate to={home} replace />} />
        <Route path="/usuarios" element={<Navigate to={usuariosDeSuLocal} replace />} />
        <Route path="/usuarios/crear" element={<Navigate to={home} replace />} />
        <Route path="/configuracion" element={<ConfiguracionPage />} />
        {localRoutes(assignedLocalId, true)}
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
    </Routes>
  )
}

/**
 * TRABAJADOR: solo la pantalla de venta de su local — Gestión de Mesas (con
 * mesas) o Venta directa (al paso). Finanzas, Inventario, RRHH y Cocina no
 * tienen ruta: caen en el `*` y vuelven a su inicio.
 */
function WorkerPosHomeRedirect({ assignedLocalId }) {
  const { alPaso, ready } = useLocalIsAlPaso(assignedLocalId)
  if (assignedLocalId && !ready) return <LoadingPage />
  const home = assignedLocalId
    ? `/local/${assignedLocalId}/pos${alPaso ? '/venta-directa' : ''}`
    : '/'
  return <Navigate to={home} replace />
}

/** Devuelve los <Route> de venta del trabajador (mismo motivo que `localRoutes`: no es un componente). */
function workerLocalRoutes(wrap) {
  return (
    <>
      <Route path="/local/:localId/pos" element={wrap(<RestaurantPosOrRedirect />)} />
      <Route path="/local/:localId/pos/mesa/:mesaId" element={wrap(<MesaAlPlano />)} />
      <Route path="/local/:localId/pos/venta-directa" element={wrap(<WorkerSalesModelGate only="alPaso"><VentaDirectaView /></WorkerSalesModelGate>)} />
      {/* "Mis turnos": el vendedor de cualquier tipo de local ve solo los suyos. */}
      <Route path="/local/:localId/pos/mis-turnos" element={wrap(<MisTurnos />)} />
    </>
  )
}

export function WorkerRoutes({ assignedLocalId }) {
  const wrap = (element) => <LocalIdGuard assignedLocalId={assignedLocalId}>{element}</LocalIdGuard>

  if (assignedLocalId) {
    return (
      <Routes>
        <Route element={<AdminLayout />}>
          <Route path="/" element={<WorkerPosHomeRedirect assignedLocalId={assignedLocalId} />} />
          {workerLocalRoutes(wrap)}
          <Route path="/configuracion" element={<ConfiguracionPage />} />
          <Route path="*" element={<WorkerPosHomeRedirect assignedLocalId={assignedLocalId} />} />
        </Route>
      </Routes>
    )
  }

  // Sin local asignado: selector de local (fallback) — sin assignedLocalId, LocalIdGuard
  // bloquea cualquier /local/:localId (no hay local válido contra el cual comparar).
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route path="/" element={<Navigate to="/admin" replace />} />
        <Route path="/admin" element={<AdminDashboard />} />
        {workerLocalRoutes(wrap)}
        <Route path="/configuracion" element={<ConfiguracionPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function AuthenticatedApp() {
  const { userRole, assignedLocalId, mustChangePassword } = useAuth()

  // #29: con la contraseña temporal sin cambiar, el backend responde 403 en
  // todas las rutas menos el login, /auth/me y el cambio. Se resuelve antes
  // de entrar, sin tocar la URL: al terminar se sigue donde se iba.
  if (mustChangePassword) {
    return (
      <ErrorBoundary>
        <CambioContrasenaObligatorio />
      </ErrorBoundary>
    )
  }

  let routes
  if (isSuperAdminRole(userRole)) {
    routes = <SuperadminRoutes />
  } else if (isAdminNegocioRole(userRole)) {
    routes = <OwnerRoutes />
  } else if (WORKER_ROLES.includes(userRole)) {
    routes = <WorkerRoutes assignedLocalId={assignedLocalId} />
  } else {
    routes = <AdminRoutes assignedLocalId={assignedLocalId} />
  }

  const app = (
    <Router>
      <OnboardingProvider>
        {/* Suspense muestra el fallback mientras se descarga el chunk de la ruta. */}
        <Suspense fallback={<LoadingPage />}>
          {routes}
        </Suspense>
      </OnboardingProvider>
    </Router>
  )

  // El vendedor entra a vender con su turno de hoy abierto: si no lo tiene, se
  // le pregunta "¿Iniciar turno?" antes de mostrarle el punto de venta.
  if (WORKER_ROLES.includes(userRole) && assignedLocalId) {
    return (
      <ErrorBoundary>
        <InicioDeTurno localId={assignedLocalId}>{app}</InicioDeTurno>
      </ErrorBoundary>
    )
  }

  return <ErrorBoundary>{app}</ErrorBoundary>
}
