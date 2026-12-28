/**
 * Auditoría B-02: las propinas de un resumen de caja (turno, apertura de la caja física o día),
 * por medio de pago.
 *
 * Regla del 15 de noviembre: la propina se registra con cualquier medio de pago. La de efectivo
 * queda en la caja y el backend ya la suma al efectivo esperado; la de tarjeta llega con el cobro y
 * no cambia lo que debería haber en la caja.
 */

const numero = (valor) => {
  const n = Number(valor)
  return Number.isFinite(n) ? n : 0
}

/**
 * `{ efectivo, tarjeta, transferencia, otros, total }`, o null si el resumen no trae propinas
 * (un backend anterior a B-02): así la pantalla simplemente no las muestra.
 */
export function propinasDelResumen(resumen) {
  const p = resumen?.propinas_por_medio
  if (!p || typeof p !== 'object') return null
  const medios = {
    efectivo: numero(p.efectivo),
    tarjeta: numero(p.tarjeta),
    transferencia: numero(p.transferencia),
    otros: numero(p.otros),
  }
  const total = resumen?.total_propinas !== undefined && resumen?.total_propinas !== null
    ? numero(resumen.total_propinas)
    : medios.efectivo + medios.tarjeta + medios.transferencia + medios.otros
  return { ...medios, total }
}

/** Suma las propinas de varios resúmenes; null si ninguno las trae. */
export function sumarPropinas(resumenes) {
  const conDato = (Array.isArray(resumenes) ? resumenes : []).map(propinasDelResumen).filter(Boolean)
  if (conDato.length === 0) return null
  return conDato.reduce((s, p) => ({
    efectivo: s.efectivo + p.efectivo,
    tarjeta: s.tarjeta + p.tarjeta,
    transferencia: s.transferencia + p.transferencia,
    otros: s.otros + p.otros,
    total: s.total + p.total,
  }), { efectivo: 0, tarjeta: 0, transferencia: 0, otros: 0, total: 0 })
}

const ETIQUETAS = [
  ['efectivo', 'Efectivo'],
  ['tarjeta', 'Tarjeta'],
  ['transferencia', 'Transferencia'],
  ['otros', 'Otros'],
]

/** Las filas que se muestran: solo los medios con propina. `[{ medio, etiqueta, monto }]`. */
export function filasDePropinas(propinas) {
  if (!propinas) return []
  return ETIQUETAS.filter(([medio]) => propinas[medio] > 0)
    .map(([medio, etiqueta]) => ({ medio, etiqueta, monto: propinas[medio] }))
}

/** «Efectivo $1.000 · Tarjeta $500», con los medios que tuvieron propina. */
export function textoPropinas(propinas, formatear) {
  return filasDePropinas(propinas).map((f) => `${f.etiqueta} ${formatear(f.monto)}`).join(' · ')
}
