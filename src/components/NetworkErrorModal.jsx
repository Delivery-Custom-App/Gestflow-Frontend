import { useEffect, useState } from 'react'
import { WifiOff, RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function NetworkErrorModal() {
  const [error, setError] = useState(null)
  const [retrying, setRetrying] = useState(false)
  // Auditoría C-05: el botón solo comprueba la conexión; no repite la acción que falló.
  const [conexion, setConexion] = useState(null) // null | 'ok' | 'sin'

  useEffect(() => {
    const handler = (e) => { setError(e.detail); setConexion(null) }
    window.addEventListener('api:network-error', handler)
    return () => window.removeEventListener('api:network-error', handler)
  }, [])

  if (!error) return null

  const handleRetry = async () => {
    setRetrying(true)
    let hay = false
    try {
      const base = import.meta.env.VITE_API_URL || ''
      // Backend V2: GET /health. Legacy: /api/health (a veces solo proxy).
      const candidates = base
        ? [`${base}/health`, `${base}/api/health`]
        : ['/health', '/api/health']
      for (const url of candidates) {
        try {
          const res = await fetch(url, { method: 'GET' })
          if (res.ok || res.status < 500) {
            hay = true
            break
          }
        } catch {
          // try next
        }
      }
    } finally {
      setConexion(hay ? 'ok' : 'sin')
      setRetrying(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-[hsl(var(--card))] rounded-2xl shadow-2xl w-full max-w-sm p-6 animate-modal-in">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-10 h-10 rounded-full bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 shrink-0">
              <WifiOff size={20} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[hsl(var(--foreground))]">Sin conexión</h2>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                {error.method !== 'GET' ? 'La acción no se completó.' : 'No se pudieron cargar los datos.'}
              </p>
            </div>
          </div>
          <button type="button" aria-label="Cerrar aviso"
            onClick={() => setError(null)}
            className="text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs text-[hsl(var(--muted-foreground))] mb-5 leading-relaxed">
          Revisa tu conexión a internet y vuelve a intentarlo. Si el problema sigue, contacta a soporte.
        </p>
        {conexion && (
          <p role="status" className={`-mt-3 mb-4 text-xs font-medium ${conexion === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>
            {conexion === 'ok' ? 'Ya hay conexión: vuelve a intentar la acción.' : 'Todavía no hay conexión con el servidor.'}
          </p>
        )}

        <div className="flex gap-2">
          <Button
            className="flex-1 gap-2"
            onClick={handleRetry}
            disabled={retrying}
          >
            <RefreshCw size={14} className={retrying ? 'animate-spin' : ''} />
            {retrying ? 'Comprobando…' : 'Comprobar conexión'}
          </Button>
          <Button variant="outline" onClick={() => setError(null)}>
            Cerrar
          </Button>
        </div>
      </div>
    </div>
  )
}
