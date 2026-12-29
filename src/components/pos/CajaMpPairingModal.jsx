import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  provisionCajaFisicaMp,
  verifyCajaFisicaMpPairing,
  putLocalMpLocation,
} from '../../lib/administrativeApi'
import { mensajeCajaFisica } from '../../lib/cajaFisica'
import { listarMaquinasDelLocal } from '../../lib/maquinasCobro'
import { listarMaquinasParaCaja, listarMaquinasSinRegistrar, ponerMaquinaEnCaja } from '../../lib/maquinasParaCaja'
import { useAuth } from '../../context/AuthContext'
import { MENSAJE_NEGOCIO_SIN_CUENTA_MP, MENSAJE_SOLO_DUENO_CONECTA_MP, puedeConectarMercadoPago } from '../../lib/rolesCaja'

/** El backend responde 400 si la cuenta MercadoPago del negocio todavía no está conectada (su mensaje viene en vos). */
const faltaCuentaMp = (msg) => /conect\S*\s+la\s+cuenta\s+mercado\s?pago/i.test(msg || '')
/** La cuenta está conectada, pero con un token: crear una caja en Mercado Pago exige OAuth. */
const faltaOauth = (msg) => /oauth|token manual/i.test(msg || '')
const botonPrincipal = 'w-full py-2.5 rounded-xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] text-sm font-semibold hover:opacity-90 transition-opacity'
const botonVolver = 'w-full py-2 rounded-lg border border-[hsl(var(--border))] text-sm text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] transition-colors disabled:opacity-50'

// step machine: 'choose_method' | 'loading_available' | 'choose_existing' | 'provisioning'
//             | 'needs_account' | 'needs_oauth' | 'needs_location' | 'awaiting_pairing' | 'verifying' | 'paired' | 'error'
export default function CajaMpPairingModal({ caja, localId, onClose, onUpdated }) {
  const { userRole } = useAuth()
  const navigate = useNavigate()
  const puedeConectar = puedeConectarMercadoPago(userRole)
  const [step, setStep]           = useState('choose_method')
  const [error, setError]         = useState(null)
  const [info, setInfo]           = useState(null)
  const [terminalId, setTerminalId] = useState(caja?.mp?.terminal_id || null)
  const [savingLocation, setSavingLocation] = useState(false)
  const [location, setLocation]   = useState({ street_name: '', city_name: '', state_name: '', latitude: '', longitude: '' })
  const [maquinas, setMaquinas] = useState([])
  const [enMercadoPago, setEnMercadoPago] = useState([])
  const [buscandoEnMp, setBuscandoEnMp] = useState(false)
  const [maquinaElegida, setMaquinaElegida] = useState('')
  const [assigning, setAssigning] = useState(false)
  // Mercado Pago no usa el nombre de la caja de GestFlow: el backend la crea con este.
  const nombreEnMp = `Caja ${String(caja?.id || '').slice(0, 8)}`

  const handleProvision = async () => {
    setStep('provisioning')
    setError(null)
    try {
      await provisionCajaFisicaMp(caja.id)
      onUpdated()
      setStep('awaiting_pairing')
    } catch (e) {
      const msg = e?.message || 'Error al provisionar en MercadoPago'
      if (faltaOauth(msg)) {
        setError(null)
        setStep('needs_oauth')
      } else if (faltaCuentaMp(msg)) {
        setError(null)
        setStep('needs_account')
      } else if (msg.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('direccion')) {
        setError(null)
        setStep('needs_location')
      } else {
        setError(msg)
        setStep('error')
      }
    }
  }

  const buscarMaquinas = () => listarMaquinasParaCaja({ localId, cajaId: caja.id })

  /** Sin `await`: las de Mercado Pago se suman cuando lleguen. */
  const buscarEnMercadoPago = () => {
    setEnMercadoPago([])
    if (!puedeConectar) return
    setBuscandoEnMp(true)
    listarMaquinasSinRegistrar()
      .then(setEnMercadoPago)
      .catch(() => {})
      .finally(() => setBuscandoEnMp(false))
  }

  const handleShowExisting = async () => {
    setStep('loading_available')
    setError(null)
    try {
      setMaquinas(await buscarMaquinas())
      setStep('choose_existing')
      buscarEnMercadoPago()
    } catch (e) {
      if (faltaCuentaMp(e?.message)) {
        setError(null)
        setStep('needs_account')
        return
      }
      setError(e?.message || 'No se pudieron cargar las máquinas')
      setStep('error')
    }
  }

  const handleSelectExisting = async (maquina) => {
    setAssigning(true)
    setError(null)
    try {
      const res = await ponerMaquinaEnCaja(maquina, { localId, cajaId: caja.id })
      onUpdated()
      setMaquinaElegida(maquina.nombre)
      setTerminalId(res?.terminal_id || null)
      setStep(res?.pairing_status === 'paired' ? 'paired' : 'awaiting_pairing')
    } catch (e) {
      setError(mensajeCajaFisica(e, 'No se pudo vincular esa máquina'))
      // Pudo quedar a medias (agregada al local, sin caja): la lista se vuelve a leer.
      onUpdated()
      await buscarMaquinas().then(setMaquinas).catch(() => {})
      buscarEnMercadoPago()
    } finally {
      setAssigning(false)
    }
  }

  useEffect(() => {
    if (caja?.mp?.pairing_status !== 'paired') return undefined
    let vigente = true
    setTerminalId(caja.mp.terminal_id)
    setStep('paired')
    // El nombre de la máquina dice más que el identificador de la terminal.
    listarMaquinasDelLocal(localId)
      .then((filas) => {
        const suya = filas.find((m) => String(m.cajaFisicaId) === String(caja.id))
        if (vigente && suya) setMaquinaElegida(suya.nombre)
      })
      .catch(() => {})
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSaveLocation = async (e) => {
    e.preventDefault()
    setSavingLocation(true)
    setError(null)
    try {
      await putLocalMpLocation(localId, {
        street_name: location.street_name.trim(),
        city_name: location.city_name.trim(),
        state_name: location.state_name.trim(),
        latitude: parseFloat(location.latitude),
        longitude: parseFloat(location.longitude),
      })
      setSavingLocation(false)
      await handleProvision()
    } catch (e) {
      setError(e?.message || 'No se pudo guardar la dirección')
      setSavingLocation(false)
    }
  }

  const handleVerify = async () => {
    setStep('verifying')
    setError(null)
    setInfo(null)
    try {
      const res = await verifyCajaFisicaMpPairing(caja.id)
      if (res.pairing_status === 'paired') {
        setTerminalId(res.terminal_id)
        setStep('paired')
        onUpdated()
      } else {
        setStep('awaiting_pairing')
        setInfo(`Todavía no vemos la máquina. Revisa que en ella hayas elegido «${nombreEnMp}» y vuelve a comprobar.`)
      }
    } catch (e) {
      setError(e?.message || 'No se pudo comprobar la vinculación')
      setStep('awaiting_pairing')
    }
  }

  const opciones = [...maquinas, ...enMercadoPago]

  const inputCls = 'h-9 w-full rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 text-sm text-[hsl(var(--foreground))] placeholder:text-[hsl(var(--muted-foreground))] shadow-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary)/0.4)] transition-colors'
  const labelCls = 'text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-xl w-full max-w-sm mx-4">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[hsl(var(--border))]">
          <div>
            <h2 className="font-semibold text-[hsl(var(--foreground))] text-sm">Vincular máquina de cobro</h2>
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Caja: <span className="font-bold text-[hsl(var(--foreground))]">{caja?.name}</span></p>
          </div>
          <button type="button" aria-label="Cerrar"
            onClick={onClose}
            className="text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] text-xl leading-none disabled:opacity-30"
            disabled={step === 'provisioning' || step === 'verifying' || assigning}
          >
            ✕
          </button>
        </div>

        <div className="px-6 py-4 space-y-3">

          {step === 'choose_method' && (
            <div className="space-y-3">
              <p className="text-xs text-[hsl(var(--muted-foreground))]">¿Cómo quieres vincularla?</p>
              <button type="button" onClick={handleShowExisting} className={botonPrincipal}>
                Elegir una máquina que ya tengo
              </button>
              <button
                type="button"
                onClick={handleProvision}
                className="w-full py-2.5 rounded-xl border-2 border-[hsl(var(--primary))] text-[hsl(var(--primary))] text-sm font-semibold hover:bg-[hsl(var(--accent))] transition-colors"
              >
                Vincular una nueva con código QR
              </button>
              {error && <p className="text-xs text-red-600">{error}</p>}
            </div>
          )}

          {step === 'loading_available' && (
            <div className="flex flex-col items-center gap-3 py-4">
              <div className="w-6 h-6 border-2 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-[hsl(var(--muted-foreground))]">Buscando tus máquinas…</p>
            </div>
          )}

          {step === 'choose_existing' && (
            <div className="space-y-3">
              {opciones.length === 0 && buscandoEnMp ? null : opciones.length === 0 ? (
                <>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    No hay otra máquina para poner en esta caja.{' '}
                    {puedeConectar ? 'Si la tuya no aparece, revísala en Máquinas POS.' : 'Si la tuya no aparece, pídele al dueño que la agregue en Máquinas POS.'}
                  </p>
                  {puedeConectar && (
                    <button type="button" onClick={() => navigate('/maquinas')} className={botonPrincipal}>
                      Ir a Máquinas POS
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">Elige la máquina que va en esta caja.</p>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {opciones.map((m) => (
                      <button
                        key={m.clave}
                        type="button"
                        disabled={assigning}
                        onClick={() => handleSelectExisting(m)}
                        className="w-full text-left px-3 py-2.5 rounded-lg border border-[hsl(var(--border))] hover:border-[hsl(var(--primary))] hover:bg-[hsl(var(--accent))] transition-colors disabled:opacity-50"
                      >
                        <p className="text-sm font-medium text-[hsl(var(--foreground))]">{m.nombre}</p>
                        <p className="text-xs text-[hsl(var(--muted-foreground))]">{m.detalle}</p>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {buscandoEnMp && (
                <p role="status" className="text-xs text-[hsl(var(--muted-foreground))] animate-pulse">Buscando en Mercado Pago…</p>
              )}
              {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
              <button type="button" onClick={() => setStep('choose_method')} disabled={assigning} className={botonVolver}>
                Volver
              </button>
            </div>
          )}

          {step === 'provisioning' && (
            <div className="flex flex-col items-center gap-3 py-4">
              <div className="w-6 h-6 border-2 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-[hsl(var(--muted-foreground))]">Preparando la caja en Mercado Pago…</p>
            </div>
          )}

          {step === 'needs_oauth' && (
            <div className="space-y-3">
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                La cuenta está conectada con un token. Para vincular con código QR hay que conectarla con el botón «Conectar con MercadoPago».
              </p>
              {puedeConectar ? (
                <>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    Se cambia en Máquinas POS. Al desconectar la cuenta hay que volver a vincular las máquinas.
                  </p>
                  <button type="button" onClick={() => navigate('/maquinas')} className={botonPrincipal}>
                    Ir a Máquinas POS
                  </button>
                </>
              ) : (
                <p className="text-xs text-[hsl(var(--muted-foreground))]">{MENSAJE_SOLO_DUENO_CONECTA_MP}</p>
              )}
              <button type="button" onClick={() => setStep('choose_method')} className={botonVolver}>
                Volver
              </button>
            </div>
          )}

          {step === 'needs_account' && (
            <div className="space-y-3">
              {puedeConectar ? (
                <>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    {MENSAJE_NEGOCIO_SIN_CUENTA_MP} Conéctala en Máquinas POS y vuelve a intentar.
                  </p>
                  <button type="button" onClick={() => navigate('/maquinas')} className="w-full py-2.5 rounded-xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] text-sm font-semibold hover:opacity-90 transition-opacity">
                    Ir a Máquinas POS
                  </button>
                </>
              ) : (
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  {MENSAJE_NEGOCIO_SIN_CUENTA_MP} {MENSAJE_SOLO_DUENO_CONECTA_MP}
                </p>
              )}
              <button type="button" onClick={() => setStep('choose_method')} className="w-full py-2 rounded-lg border border-[hsl(var(--border))] text-sm text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] transition-colors">
                Volver
              </button>
            </div>
          )}

          {step === 'error' && (
            <div className="space-y-3">
              <p className="text-xs text-red-600">{error}</p>
              <button onClick={() => setStep('choose_method')} className="w-full py-2.5 rounded-xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] text-sm font-semibold hover:opacity-90 transition-opacity">
                Reintentar
              </button>
            </div>
          )}

          {step === 'needs_location' && (
            <form onSubmit={handleSaveLocation} className="space-y-3">
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                Mercado Pago pide la dirección del local para vincular con código QR. Complétala una sola vez.
              </p>
              {error && <p className="text-xs text-red-600">{error}</p>}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="caja-mp-pairing-modal-calle" className={labelCls}>Calle</label>
                <input id="caja-mp-pairing-modal-calle" required className={inputCls} value={location.street_name} onChange={e => setLocation(l => ({ ...l, street_name: e.target.value }))} placeholder="Ej: Veinte Norte" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="caja-mp-pairing-modal-comuna" className={labelCls}>Comuna</label>
                  <input id="caja-mp-pairing-modal-comuna" required className={inputCls} value={location.city_name} onChange={e => setLocation(l => ({ ...l, city_name: e.target.value }))} placeholder="Ej: Viña Del Mar" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="caja-mp-pairing-modal-region" className={labelCls}>Región</label>
                  <input id="caja-mp-pairing-modal-region" required className={inputCls} value={location.state_name} onChange={e => setLocation(l => ({ ...l, state_name: e.target.value }))} placeholder="Ej: Valparaíso" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="caja-mp-pairing-modal-latitud" className={labelCls}>Latitud</label>
                  <input id="caja-mp-pairing-modal-latitud" required type="number" step="any" className={inputCls} value={location.latitude} onChange={e => setLocation(l => ({ ...l, latitude: e.target.value }))} placeholder="-33.0125" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="caja-mp-pairing-modal-longitud" className={labelCls}>Longitud</label>
                  <input id="caja-mp-pairing-modal-longitud" required type="number" step="any" className={inputCls} value={location.longitude} onChange={e => setLocation(l => ({ ...l, longitude: e.target.value }))} placeholder="-71.5422" />
                </div>
              </div>
              <button type="submit" disabled={savingLocation} className="w-full py-2.5 rounded-xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity">
                {savingLocation ? 'Guardando...' : 'Guardar y continuar'}
              </button>
            </form>
          )}

          {step === 'awaiting_pairing' && (
            <div className="space-y-3">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <p className="text-sm font-semibold text-blue-900 mb-2">Falta escanear el código</p>
                <ol className="text-xs text-blue-700 space-y-1 list-decimal list-inside">
                  <li>Enciende la máquina de cobro.</li>
                  <li>En tu celular, abre Mercado Pago con la cuenta del negocio.</li>
                  <li>Escanea el código QR que muestra la máquina.</li>
                  <li>En la máquina, elige <span className="font-bold">«{nombreEnMp}»</span>: así aparece «{caja?.name}» en Mercado Pago.</li>
                </ol>
              </div>
              {info && <p className="text-xs text-[hsl(var(--muted-foreground))]">{info}</p>}
              {error && <p className="text-xs text-red-600">{error}</p>}
              <button
                onClick={handleVerify}
                disabled={step === 'verifying'}
                className="w-full py-2.5 rounded-xl bg-[#009ee3] hover:bg-[#0082c0] text-white text-sm font-semibold disabled:opacity-50 transition-colors"
              >
                Ya la escaneé, comprobar
              </button>
            </div>
          )}

          {step === 'verifying' && (
            <div className="flex flex-col items-center gap-3 py-4">
              <div className="w-6 h-6 border-2 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-[hsl(var(--muted-foreground))]">Consultando a Mercado Pago…</p>
            </div>
          )}

          {step === 'paired' && (
            <div className="space-y-3 text-center py-2">
              <p className="text-3xl">✅</p>
              <p className="text-sm font-semibold text-[hsl(var(--foreground))]">Máquina vinculada</p>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                {maquinaElegida ? `«${maquinaElegida}» quedó en ${caja?.name}.` : `${caja?.name} ya tiene su máquina de cobro.`}
                {terminalId ? ` Nº terminado en ${String(terminalId).slice(-4)}.` : ''}
              </p>
              <button onClick={onClose} className="w-full py-2.5 rounded-xl border border-[hsl(var(--border))] text-sm text-[hsl(var(--foreground))] hover:bg-[hsl(var(--accent))] transition-colors">
                Cerrar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
