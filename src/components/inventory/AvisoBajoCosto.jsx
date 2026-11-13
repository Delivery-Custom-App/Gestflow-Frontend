/**
 * Auditoría B-13: avisa (sin bloquear) cuando el precio de venta queda bajo el costo.
 * Puede ser a propósito (una promoción), por eso no impide guardar.
 */
export default function AvisoBajoCosto({ precio, costo }) {
  const p = Number(precio)
  const c = Number(costo)
  if (precio === '' || costo === '' || !(p > 0) || !(c > 0) || p >= c) return null
  return (
    <p role="status" className="text-xs font-medium text-amber-700 dark:text-amber-400">
      Vas a vender bajo el costo.
    </p>
  )
}
