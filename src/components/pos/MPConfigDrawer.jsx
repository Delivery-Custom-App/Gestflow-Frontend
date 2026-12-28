import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import {
  CreditCard, Trash2, RefreshCw, X,
  ChevronDown, ChevronUp, Wifi,
  CheckCircle2, Settings2,
} from 'lucide-react'
import { apiRequest } from '../../lib/apiClient'
import { ayudaDelModo, cambiarModoLector, listarLectores } from '../../lib/lectoresApi'
import { isV2FeatureEnabled } from '../../lib/v2Features'
import { useAuth } from '../../context/AuthContext'
import { MENSAJE_NEGOCIO_SIN_CUENTA_MP, MENSAJE_SOLO_DUENO_CONECTA_MP, puedeConectarMercadoPago } from '../../lib/rolesCaja'
import { toast } from 'sonner'

const EMPTY_MANUAL = { mp_pos_id: '', name: '' }
const MP_POS_WEBHOOKS = isV2FeatureEnabled('mpPosWebhooks')
const FEATURE_SOON_MSG = 'Todavía no está disponible. Prueba de nuevo más tarde.'

function pointMachineId(value) {
  const raw = String(value || '').trim()
  if (!raw) return '—'
  const parts = raw.split('__').filter(Boolean)
  return parts[parts.length - 1] || raw
}

function displayMachineId(device) {
  return device?.machine_id || pointMachineId(device?.id || device?.mp_pos_id)
}

/**
 * Lectores de tarjeta de UN local. La cuenta de Mercado Pago es del negocio: aquí solo
 * se ve si está conectada; se conecta y desconecta en Máquinas POS (CuentaMercadoPagoDrawer).
 */
export default function MPConfigDrawer({ localId, onClose, open = true }) {
  const { userRole } = useAuth()
  const navigate = useNavigate()
  const puedeConectar = puedeConectarMercadoPago(userRole)

  const [mpStatus, setMpStatus] = useState(undefined) // undefined = cargando

  // ── Devices ───────────────────────────────────────────────────────────────
  const [registered, setRegistered]   = useState([])
  const [discovered, setDiscovered]   = useState(null)
  const [discovering, setDiscovering] = useState(false)
  const [linking, setLinking]         = useState(null)

  // ── Manual device (avanzado) ────────────────────────────────────────────
  const [showManual, setShowManual]   = useState(false)
  const [manualForm, setManualForm]   = useState(EMPTY_MANUAL)
  const [saving, setSaving]           = useState(false)
  const [togglingMode, setTogglingMode] = useState(null)
  const [lectores, setLectores] = useState([])   // inventario real del local (/pos-machines)

  const loading = mpStatus === undefined

  /** `isStale` permite descartar la respuesta si el efecto que la pidió ya se limpió. */
  const fetchAll = useCallback(async (isStale = () => false) => {
    try {
      const status = await apiRequest(`/locals/${localId}/mp-settings`)
      if (isStale()) return
      setMpStatus(status)

      if (MP_POS_WEBHOOKS) {
        const posData = await apiRequest(`/webhooks/mercadopago-pos?local_id=${localId}`).catch(() => [])
        if (isStale()) return
        setRegistered(posData || [])
      } else {
        setRegistered([])
      }

      // Inventario real de lectores del local, el mismo que lee la app móvil.
      const maquinas = await listarLectores(localId).catch(() => [])
      if (isStale()) return
      setLectores(maquinas)
    } catch (err) {
      if (isStale()) return
      setMpStatus(null)
      toast.error('No se pudo cargar la configuración: ' + err.message)
    }
  }, [localId])

  useEffect(() => {
    let stale = false
    if (open) fetchAll(() => stale)
    return () => {
      stale = true
    }
  }, [open, fetchAll])

  // ── Discover handler ──────────────────────────────────────────────────────
  async function handleDiscover() {
    if (!MP_POS_WEBHOOKS) {
      toast.info(FEATURE_SOON_MSG)
      return
    }
    setDiscovering(true)
    try {
      const data = await apiRequest(`/webhooks/mercadopago-pos/discover?local_id=${localId}`)
      const devices = data?.devices || []
      const registeredIds = new Set(registered.map(r => r.mp_pos_id))
      setDiscovered(devices.filter(d => !registeredIds.has(d.id)))

      if (data?.demo) {
        toast.info('Conecta tu cuenta MercadoPago primero.')
      } else if (devices.length === 0) {
        toast.info('No encontramos lectores nuevos.')
      } else {
        toast.success(`${devices.length} lector(es) encontrado(s)`)
      }
    } catch (err) {
      toast.error('No se pudo buscar lectores: ' + err.message)
    } finally {
      setDiscovering(false)
    }
  }

  // ── Link / unlink handlers ────────────────────────────────────────────────
  async function handleLink(device) {
    if (!MP_POS_WEBHOOKS) {
      toast.info(FEATURE_SOON_MSG)
      return
    }
    const terminalName = device.name || `Lector ${displayMachineId(device)}`
    setLinking(device.id)
    try {
      await apiRequest('/webhooks/mercadopago-pos', {
        method: 'POST',
        body: {
          mp_pos_id: device.id,
          local_id: localId,
          name: terminalName,
          pos_id: device.pos_id ? String(device.pos_id) : null,
          terminal_id: device.terminal_id || device.id,
          operating_mode: device.operating_mode || null,
        },
      })
      toast.success(`Lector agregado: ${terminalName}`)
      setDiscovered(prev => prev?.filter(d => d.id !== device.id) ?? [])
      await fetchAll()
    } catch (err) {
      toast.error('No se pudo agregar el lector: ' + err.message)
    } finally {
      setLinking(null)
    }
  }

  async function handleDelete(pos) {
    if (!MP_POS_WEBHOOKS) {
      toast.info(FEATURE_SOON_MSG)
      return
    }
    if (!confirm(`¿Quitar el lector "${pos.name || 'sin nombre'}"?`)) return
    try {
      await apiRequest(`/webhooks/mercadopago-pos/${pos.id}`, { method: 'DELETE' })
      toast.success('Lector quitado')
      await fetchAll()
    } catch (err) {
      toast.error('No se pudo quitar: ' + err.message)
    }
  }

  async function handleToggleMode(pos) {
    const nextMode = pos.operating_mode === 'PDV' ? 'STANDALONE' : 'PDV'
    setTogglingMode(pos.id)
    try {
      await cambiarModoLector(pos.mp_pos_id, nextMode)
      toast.success(nextMode === 'PDV' ? 'Cobro automático activado' : 'Cobro manual activado')
      await fetchAll()
    } catch (err) {
      toast.error('No se pudo cambiar: ' + err.message)
    } finally {
      setTogglingMode(null)
    }
  }

  async function handleManualAdd(e) {
    e.preventDefault()
    if (!MP_POS_WEBHOOKS) {
      toast.info(FEATURE_SOON_MSG)
      return
    }
    if (!manualForm.mp_pos_id.trim()) { toast.error('Falta el ID del lector'); return }
    setSaving(true)
    try {
      await apiRequest('/webhooks/mercadopago-pos', {
        method: 'POST',
        body: { mp_pos_id: manualForm.mp_pos_id.trim(), local_id: localId, name: manualForm.name.trim() || null },
      })
      toast.success('Lector agregado')
      setManualForm(EMPTY_MANUAL)
      setShowManual(false)
      await fetchAll()
    } catch (err) {
      toast.error('No se pudo agregar: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  const connected = mpStatus?.configured === true

  return (
    <>
      {/* Overlay */}
      <div role="presentation"
        className={`fixed inset-0 bg-black/60 transition-opacity duration-300 ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        style={{ zIndex: 500 }}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className={`fixed inset-y-0 right-0 w-full max-w-md bg-[hsl(var(--card))] shadow-2xl border-l border-[hsl(var(--border))] flex flex-col transform transition-transform duration-300 ease-in-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        style={{ zIndex: 501 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[hsl(var(--border))] shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10">
              <CreditCard className="h-4 w-4 text-blue-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[hsl(var(--foreground))]">Cobro con tarjeta</h2>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">MercadoPago Point</p>
            </div>
          </div>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="rounded-lg p-2 hover:bg-[hsl(var(--muted))] transition-colors">
            <X className="h-4 w-4 text-[hsl(var(--muted-foreground))]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* ── 1. CUENTA ── */}
          <section className="space-y-3">
            {loading ? (
              <div className="h-16 rounded-lg bg-[hsl(var(--muted)/0.4)] animate-pulse" />
            ) : mpStatus === null ? (
              <p role="alert" className="text-sm text-center text-[hsl(var(--muted-foreground))]">No se pudo consultar la cuenta. Cierra y vuelve a intentar.</p>
            ) : connected ? (
              <div className="flex items-center gap-2.5 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Cuenta conectada</p>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300">Es la cuenta del negocio, la misma para todos sus locales.</p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-center py-2">
                <div>
                  <p className="text-sm text-[hsl(var(--foreground))] font-medium">{MENSAJE_NEGOCIO_SIN_CUENTA_MP}</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                    {puedeConectar ? 'Conéctala una vez en Máquinas POS y sirve para todos tus locales.' : MENSAJE_SOLO_DUENO_CONECTA_MP}
                  </p>
                </div>
                {puedeConectar && (
                  <Button type="button" onClick={() => navigate('/maquinas')}>Ir a Máquinas POS</Button>
                )}
              </div>
            )}
          </section>

          {connected && (
            <>
              <div className="border-t border-[hsl(var(--border))]" />

              {/* ── 2. LECTORES ── */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-[hsl(var(--foreground))]">Lectores de tarjeta</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleDiscover}
                    disabled={discovering}
                    className="gap-2"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${discovering ? 'animate-spin' : ''}`} />
                    {discovering ? 'Buscando...' : 'Buscar lectores'}
                  </Button>
                </div>

                {discovered !== null && discovered.length > 0 && (
                  <div className="space-y-2">
                    {discovered.map(device => (
                      <div
                        key={device.id}
                        className="border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 rounded-xl p-3 flex items-center gap-3"
                      >
                        <Wifi className="h-4 w-4 text-blue-500 shrink-0" />
                        <p className="flex-1 text-sm font-medium text-[hsl(var(--foreground))]">
                          Lector {displayMachineId(device)}
                        </p>
                        <Button
                          size="sm"
                          onClick={() => handleLink(device)}
                          disabled={linking === device.id}
                          className="h-8 px-3 text-xs"
                        >
                          {linking === device.id ? 'Agregando...' : 'Agregar'}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {loading ? (
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">Cargando...</p>
                ) : registered.length === 0 ? (
                  <div className="rounded-xl border-2 border-dashed border-[hsl(var(--border))] py-8 px-4 text-center">
                    <Wifi className="h-6 w-6 text-[hsl(var(--muted-foreground))] mx-auto mb-2 opacity-50" />
                    <p className="text-xs text-[hsl(var(--muted-foreground))]">
                      Todavía no agregaste ningún lector.<br />Toca «Buscar lectores» para encontrarlo.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {registered.map(pos => (
                      <li
                        key={pos.id}
                        className="p-3 border border-[hsl(var(--border))] rounded-xl bg-[hsl(var(--card))] space-y-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-[hsl(var(--foreground))]">
                              {pos.name || `Lector ${displayMachineId(pos)}`}
                            </span>
                            <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 px-2 py-0.5 rounded-full">
                              Activo
                            </span>
                          </div>
                          <button
                            onClick={() => handleDelete(pos)}
                            title="Quitar lector"
                            className="p-1.5 rounded hover:bg-[hsl(var(--muted))] text-red-500 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="rounded-lg bg-[hsl(var(--muted)/0.35)] p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-[hsl(var(--muted-foreground))]">
                              {pos.operating_mode === 'PDV'
                                ? 'Cobro automático: la app envía el monto al lector.'
                                : 'Cobro manual: escribes el monto en el lector.'}
                            </span>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleMode(pos)}
                            disabled={togglingMode === pos.id}
                            className="w-full h-8 text-xs"
                          >
                            {togglingMode === pos.id
                              ? 'Cambiando...'
                              : pos.operating_mode === 'PDV'
                                ? 'Cambiar a cobro manual'
                                : 'Cambiar a cobro automático'}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}

          {/* ── LECTORES DEL LOCAL (inventario real, /pos-machines) ── */}
          {lectores.length > 0 && (
            <>
              <div className="border-t border-[hsl(var(--border))]" />
              <section className="space-y-3">
                <div>
                  <p className="text-sm font-semibold text-[hsl(var(--foreground))]">Lectores del local</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    Los que el sistema tiene registrados, con el modo en el que está cada uno.
                  </p>
                </div>
                <ul className="space-y-2">
                  {lectores.map((lector) => (
                    <li key={lector.id} className="flex items-start justify-between gap-3 p-3 border border-[hsl(var(--border))] rounded-xl bg-[hsl(var(--card))]">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[hsl(var(--foreground))] truncate">
                          {lector.name || 'Lector sin nombre'}
                        </p>
                        <p className="text-xs text-[hsl(var(--muted-foreground))]">
                          {lector.modo}
                          {ayudaDelModo(lector.operating_mode) ? ` · ${ayudaDelModo(lector.operating_mode)}` : ''}
                        </p>
                      </div>
                      <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        lector.activo
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                          : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]'
                      }`}>
                        {lector.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  El modo se cambia desde la terminal registrada de arriba: el cambio viaja a MercadoPago
                  y necesita la cuenta conectada.
                </p>
              </section>
            </>
          )}

          {/* ── OPCIONES AVANZADAS ── */}
          {connected && <section className="border-t border-[hsl(var(--border))] pt-6">
            <button
              onClick={() => setShowManual(v => !v)}
              className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
            >
              {showManual ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <Settings2 className="h-3.5 w-3.5" />
              Opciones avanzadas
            </button>

            {showManual && (
              <div className="mt-3 space-y-4 bg-[hsl(var(--muted)/0.3)] rounded-xl p-4 border border-[hsl(var(--border))]">
                  <form onSubmit={handleManualAdd} className="space-y-2">
                    <p className="text-xs font-medium text-[hsl(var(--foreground))]">Agregar lector por ID</p>
                    <label htmlFor="mp-config-lector-id" className="sr-only">ID del lector</label>
                    <input id="mp-config-lector-id"
                      type="text"
                      value={manualForm.mp_pos_id}
                      onChange={e => setManualForm(f => ({ ...f, mp_pos_id: e.target.value }))}
                      placeholder="ID del lector"
                      className="w-full h-9 border border-[hsl(var(--border))] rounded-md px-3 text-sm bg-[hsl(var(--card))] focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary)/0.3)]"
                      required
                    />
                    <label htmlFor="mp-config-lector-nombre" className="sr-only">Nombre del lector (opcional)</label>
                    <input id="mp-config-lector-nombre"
                      type="text"
                      value={manualForm.name}
                      onChange={e => setManualForm(f => ({ ...f, name: e.target.value }))}
                      placeholder="Nombre (opcional)"
                      className="w-full h-9 border border-[hsl(var(--border))] rounded-md px-3 text-sm bg-[hsl(var(--card))] focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary)/0.3)]"
                    />
                    <div className="flex justify-end">
                      <Button type="submit" size="sm" disabled={saving}>
                        {saving ? 'Guardando...' : 'Agregar'}
                      </Button>
                    </div>
                  </form>
              </div>
            )}
          </section>}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-3 border-t border-[hsl(var(--border))] flex justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </>
  )
}
