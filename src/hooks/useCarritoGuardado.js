import { useEffect, useRef } from 'react'

/**
 * Auditoría C-07: el carrito de la venta directa sobrevive a una recarga de la pestaña.
 * Se guarda en sessionStorage con una clave por local y turno (`clave`); al cambiar de turno
 * es otro carrito. Si el almacenamiento no está disponible, el carrito funciona igual.
 */
export function useCarritoGuardado(clave, cantidades, setCantidades) {
  const restaurada = useRef(null)

  useEffect(() => {
    if (!clave || restaurada.current === clave) return
    restaurada.current = clave
    try {
      const guardado = JSON.parse(window.sessionStorage.getItem(clave) || 'null')
      if (guardado && typeof guardado === 'object' && Object.keys(guardado).length > 0) {
        setCantidades((actual) => (Object.keys(actual).length > 0 ? actual : guardado))
      }
    } catch { /* sin almacenamiento o dato corrupto: carrito vacío */ }
  }, [clave, setCantidades])

  useEffect(() => {
    if (!clave || restaurada.current !== clave) return
    try {
      const conAlgo = Object.values(cantidades || {}).some((n) => Number(n) > 0)
      if (conAlgo) window.sessionStorage.setItem(clave, JSON.stringify(cantidades))
      else window.sessionStorage.removeItem(clave)
    } catch { /* sin almacenamiento */ }
  }, [clave, cantidades])
}

export const claveCarrito = (localId, turnoId) => (localId && turnoId ? `gestflow-carrito:${localId}:${turnoId}` : null)
