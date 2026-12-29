import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  CheckCircle2, ChevronDown, ChevronUp, CreditCard, Link2, RefreshCw, Settings2, Trash2, X,
} from 'lucide-react'
import { apiRequest } from '../../lib/apiClient'
import { toast } from 'sonner'
import { avisoDeMercadoPago, origenesConfiables } from '../../lib/avisoMercadoPago'

/** Desconectar alcanza a todos los locales: el backend borra también los vínculos de sus cajas y lectores. */
function textoDesconectar(cantidadLocales) {
  const quienes = cantidadLocales > 1 ? `los ${cantidadLocales} locales del negocio` : 'el negocio'
  return `¿Desconectar la cuenta de Mercado Pago? Vale para ${quienes}: no se podrá cobrar con las máquinas Point `
    + 'hasta conectar una cuenta y volver a vincular cada caja.'
}

/**
 * Cuenta de Mercado Pago del NEGOCIO: una sola para todos sus locales. Se abre solo desde
 * Máquinas POS. Las rutas del backend piden un local únicamente para saber de qué negocio
 * es, así que `localId` puede ser cualquiera de los suyos.
 */
export default function CuentaMercadoPagoDrawer({ localId, cantidadLocales = 1, onClose, open = true }) {
  // ── Credentials ──────────────────────────────────────────────────────────
  const [mpStatus, setMpStatus]           = useState(undefined) // undefined = cargando
  const [tokenInput, setTokenInput]       = useState('')
  const [savingCred, setSavingCred]       = useState(false)

  // ── OAuth ─────────────────────────────────────────────────────────────────
  const [oauthConnecting, setOauthConnecting] = useState(false)
  const oauthPopupRef = useRef(null)
  const oauthCleanupRef = useRef(null)
  const [showManual, setShowManual]   = useState(false)

  const loading = mpStatus === undefined
  const connected = mpStatus?.configured === true

  /** `isStale` permite descartar la respuesta si el efecto que la pidió ya se limpió. */
  const fetchAll = useCallback(async (isStale = () => false) => {
    try {
      const status = await apiRequest(`/locals/${localId}/mp-settings`)
      if (!isStale()) setMpStatus(status)
    } catch (err) {
      if (isStale()) return
      setMpStatus(null)
      toast.error('No se pudo cargar la configuración: ' + err.message)
    }
  }, [localId])

  const cancelOAuthListeners = useCallback(() => {
    if (oauthCleanupRef.current) {
      oauthCleanupRef.current()
      oauthCleanupRef.current = null
    }
  }, [])

  useEffect(() => {
    let stale = false
    if (open) fetchAll(() => stale)
    return () => {
      stale = true
      cancelOAuthListeners()
    }
  }, [open, fetchAll, cancelOAuthListeners])

  // ── OAuth handlers ────────────────────────────────────────────────────────

  async function handleOAuthConnect() {
    if (!localId || oauthConnecting) return
    if (mpStatus?.oauth_available !== true) {
      setShowManual(true)
      return
    }
    cancelOAuthListeners()

    let authorizationUrl = ''
    try {
      const { authorization_url } = await apiRequest('/mp-oauth/exchange', {
        method: 'POST',
        body: { local_id: localId },
      })
      authorizationUrl = authorization_url
    } catch (err) {
      if (err.status === 401) {
        toast.error('Tu sesión expiró. Vuelve a iniciar sesión para conectar MercadoPago.')
      } else {
        toast.error('No se pudo iniciar la conexión con MercadoPago: ' + err.message)
      }
      return
    }
    const popup = window.open(authorizationUrl, 'mp_oauth', 'width=660,height=730,left=200,top=80,toolbar=no,menubar=no,scrollbars=yes')

    if (!popup) {
      toast.error('No se pudo abrir la ventana. Permite ventanas emergentes para este sitio.')
      return
    }

    oauthPopupRef.current = popup
    setOauthConnecting(true)

    // #171: solo el aviso de esta ventana y de la API o el front.
    const origenes = origenesConfiables()
    function onMessage(e) {
      const tipo = avisoDeMercadoPago(e, popup, origenes)
      if (tipo === 'mp_oauth_success') finish(true)
      else if (tipo === 'mp_oauth_error') finish(false)
    }

    function finish(success) {
      window.removeEventListener('message', onMessage)
      clearInterval(pollInterval)
      setOauthConnecting(false)
      oauthCleanupRef.current = null
      if (success) {
        toast.success('¡Cuenta MercadoPago conectada!')
        fetchAll()
      } else {
        toast.error('No se pudo conectar la cuenta. Intenta de nuevo.')
      }
    }

    // La ventana se cerró sin aviso reconocido: o la persona la cerró, o la página de retorno
    // vive en otra dirección (un túnel). Quien sabe si quedó conectada es el backend.
    const pollInterval = setInterval(async () => {
      if (!popup.closed) return
      window.removeEventListener('message', onMessage)
      clearInterval(pollInterval)
      setOauthConnecting(false)
      oauthCleanupRef.current = null
      try {
        const status = await apiRequest(`/locals/${localId}/mp-settings`)
        if (status?.configured) {
          setMpStatus(status)
          toast.success('¡Cuenta MercadoPago conectada!')
        }
      } catch {
        // El panel queda como estaba; se vuelve a consultar al abrirlo.
      }
    }, 800)

    window.addEventListener('message', onMessage)

    oauthCleanupRef.current = () => {
      window.removeEventListener('message', onMessage)
      clearInterval(pollInterval)
    }
  }

  // ── Manual token handlers ─────────────────────────────────────────────────
  async function handleSaveToken(e) {
    e.preventDefault()
    if (!tokenInput.trim()) { toast.error('Ingresa el token'); return }
    setSavingCred(true)
    try {
      await apiRequest(`/locals/${localId}/mp-settings`, {
        method: 'PUT',
        body: { access_token: tokenInput.trim() },
      })
      toast.success('Cuenta conectada')
      setTokenInput('')
      setShowManual(false)
      await fetchAll()
    } catch (err) {
      toast.error('No se pudo guardar: ' + err.message)
    } finally {
      setSavingCred(false)
    }
  }

  async function handleRemoveToken() {
    if (!confirm(textoDesconectar(cantidadLocales))) return
    try {
      await apiRequest(`/locals/${localId}/mp-settings`, { method: 'DELETE' })
      toast.success('Cuenta desconectada')
      await fetchAll()
    } catch (err) {
      toast.error('No se pudo desconectar: ' + err.message)
    }
  }

  if (!open) return null

  return (
    <>
      <div role="presentation" className="fixed inset-0 bg-black/60" style={{ zIndex: 500 }} onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cuenta-mp-titulo"
        className="fixed inset-y-0 right-0 w-full max-w-md bg-[hsl(var(--card))] shadow-2xl border-l border-[hsl(var(--border))] flex flex-col"
        style={{ zIndex: 501 }}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[hsl(var(--border))] shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10">
              <CreditCard className="h-4 w-4 text-blue-500" />
            </div>
            <div>
              <h2 id="cuenta-mp-titulo" className="text-base font-bold text-[hsl(var(--foreground))]">Cuenta de Mercado Pago</h2>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">Una sola para todo el negocio</p>
            </div>
          </div>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="rounded-lg p-2 hover:bg-[hsl(var(--muted))] transition-colors">
            <X className="h-4 w-4 text-[hsl(var(--muted-foreground))]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <section className="space-y-3">
            {loading ? (
              <div className="h-16 rounded-lg bg-[hsl(var(--muted)/0.4)] animate-pulse" />
            ) : mpStatus === null ? (
              <p role="alert" className="text-sm text-center text-[hsl(var(--muted-foreground))]">No se pudo consultar la cuenta. Cierra y vuelve a intentar.</p>
            ) : connected ? (
              /* ── Cuenta conectada ── */
              <div className="flex items-center justify-between p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Cuenta conectada</p>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300">Sirve para todos los locales del negocio.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveToken}
                  className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Desconectar
                </button>
              </div>
            ) : (
              /* ── Sin cuenta ── */
              <div className="space-y-3">
                <div className="text-center py-2">
                  <p className="text-sm text-[hsl(var(--foreground))] font-medium">Conecta tu cuenta de MercadoPago</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                    Es una sola para el negocio: se conecta una vez y sirve para todos tus locales.
                  </p>
                </div>

                {/* OAuth — primary action */}
                <button
                  onClick={handleOAuthConnect}
                  disabled={oauthConnecting || mpStatus?.oauth_available !== true}
                  className="w-full flex items-center justify-center gap-2.5 h-11 rounded-xl font-semibold text-sm text-white bg-[#009ee3] hover:bg-[#0082c0] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  {oauthConnecting ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Esperando autorización...
                    </>
                  ) : (
                    <>
                      <Link2 className="h-4 w-4" />
                      Conectar con MercadoPago
                    </>
                  )}
                </button>

                {mpStatus?.oauth_available !== true && (
                  <p className="text-xs text-center text-[hsl(var(--muted-foreground))]">
                    La conexión rápida no está disponible ahora. Usa la opción avanzada más abajo.
                  </p>
                )}
              </div>
            )}
          </section>

          {mpStatus && !connected && (
            <section className="border-t border-[hsl(var(--border))] pt-6">
              <button
                type="button"
                aria-expanded={showManual}
                onClick={() => setShowManual(v => !v)}
                className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
              >
                {showManual ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                <Settings2 className="h-3.5 w-3.5" />
                Opciones avanzadas
              </button>
              {showManual && (
                <div className="mt-3 bg-[hsl(var(--muted)/0.3)] rounded-xl p-4 border border-[hsl(var(--border))]">
                  <form onSubmit={handleSaveToken} className="space-y-2">
                    <p className="text-xs font-medium text-[hsl(var(--foreground))]">Conectar con un token</p>
                    <label htmlFor="mp-config-token" className="sr-only">Token de acceso de MercadoPago</label>
                    <input id="mp-config-token"
                      type="password"
                      value={tokenInput}
                      onChange={e => setTokenInput(e.target.value)}
                      placeholder="Pega el token aquí"
                      className="w-full h-9 border border-[hsl(var(--border))] rounded-md px-3 text-sm bg-[hsl(var(--card))] focus:outline-none focus:ring-2 focus:ring-blue-400/40"
                      autoComplete="off"
                    />
                    <div className="flex justify-end">
                      <Button type="submit" size="sm" disabled={savingCred}>
                        {savingCred ? 'Guardando...' : 'Conectar'}
                      </Button>
                    </div>
                  </form>
                </div>
              )}
            </section>
          )}
        </div>

        <div className="shrink-0 px-6 py-3 border-t border-[hsl(var(--border))] flex justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </>
  )
}
