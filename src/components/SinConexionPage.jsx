import { WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '../context/AuthContext'

/**
 * Auditoría C-01: al abrir la app con una sesión guardada, el servidor no respondió. Antes se borraba
 * la sesión y aparecía el login; ahora la sesión se conserva, se reintenta sola cada 10 segundos y,
 * cuando el servidor vuelve, la app sigue donde estaba.
 */
export default function SinConexionPage() {
  const { reintentarSesion, logout } = useAuth()
  return (
    <main className="flex min-h-screen items-center justify-center bg-[hsl(var(--background))] px-5">
      <div role="alert" className="w-full max-w-sm rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 text-center shadow-sm">
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400">
          <WifiOff size={22} aria-hidden="true" />
        </span>
        <h1 className="text-base font-bold text-[hsl(var(--foreground))]">No hay conexión con el servidor</h1>
        <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
          Tu sesión sigue abierta. Volvemos a intentar cada 10 segundos; cuando el servidor responda, seguirás donde estabas.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button onClick={reintentarSesion}>Reintentar ahora</Button>
          <button type="button" onClick={logout}
            className="text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]">
            Cerrar sesión
          </button>
        </div>
      </div>
    </main>
  )
}
