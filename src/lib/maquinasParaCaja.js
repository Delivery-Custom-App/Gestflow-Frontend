/**
 * Las máquinas que se pueden poner en una caja física desde Caja y turnos:
 * las registradas sin caja, las que están en otra caja del local y, solo para
 * el dueño, las que Mercado Pago ve en la cuenta y GestFlow todavía no tiene.
 * Antes solo se ofrecían las primeras, y con la máquina en otra caja o sin
 * registrar el cuadro decía que no había ninguna.
 */
import { assignExistingMpPos, getAvailableMpPos, getCajasFisicasByLocal } from './administrativeApi'
import { asignarCajaAMaquina } from './cajaFisica'
import { listarMaquinasDelLocal } from './maquinasCobro'
import { listarMaquinasDelNegocio, registrarTerminal } from './maquinasNegocio'

export const NO_QUEDO_EN_LA_CAJA = 'La máquina se agregó al local, pero no quedó en esta caja. Elígela de nuevo.'

const finDe = (terminalId) => (terminalId ? `Nº terminado en ${String(terminalId).slice(-4)}` : '')

/** Las que GestFlow ya tiene: sin caja o en otra caja del local. */
export async function listarMaquinasParaCaja({ localId, cajaId }) {
  // Si falla esta, falla todo: es la que dice si el negocio tiene cuenta.
  const libres = await getAvailableMpPos(localId)
  const [delLocal, cajas] = await Promise.all([
    listarMaquinasDelLocal(localId).catch(() => []),
    getCajasFisicasByLocal(localId).catch(() => []),
  ])
  const cajaPorId = new Map(cajas.map((c) => [String(c.id), c]))

  const sinCaja = (libres || []).map((p) => ({
    tipo: 'libre',
    clave: `libre-${p.id}`,
    nombre: p.name || 'Máquina sin nombre',
    detalle: ['Sin caja', finDe(p.terminal_id)].filter(Boolean).join(' · '),
    posId: p.id,
  }))

  const enOtraCaja = delLocal
    .filter((m) => m.cajaFisicaId && String(m.cajaFisicaId) !== String(cajaId))
    .filter((m) => m.activa !== false && (!m.proveedor || m.proveedor === 'mercadopago'))
    // Una caja creada en Mercado Pago que aún espera su máquina no se puede mover.
    .filter((m) => cajaPorId.get(String(m.cajaFisicaId))?.mp?.pairing_status !== 'awaiting_pairing')
    .map((m) => ({
      tipo: 'otra',
      clave: `otra-${m.id}`,
      nombre: m.nombre,
      detalle: `Ahora está en ${cajaPorId.get(String(m.cajaFisicaId))?.name || 'otra caja'}. Si la eliges, pasa a esta.`,
      maquinaId: m.id,
    }))

  return [...sinCaja, ...enOtraCaja]
}

/**
 * Las que Mercado Pago ve y GestFlow no (solo el dueño puede pedirlas). Va aparte
 * porque consulta a Mercado Pago y puede tardar: la lista no espera por ellas.
 */
export async function listarMaquinasSinRegistrar() {
  const negocio = await listarMaquinasDelNegocio()
  return (negocio?.sin_registrar || []).map((s) => ({
    tipo: 'nueva',
    clave: `nueva-${s.terminal_id}`,
    nombre: s.name || 'Máquina sin nombre',
    detalle: ['Está en tu cuenta de Mercado Pago', finDe(s.terminal_id)].filter(Boolean).join(' · '),
    terminalId: s.terminal_id,
  }))
}

/** Deja la máquina elegida en la caja. Devuelve `pairing_status` si el backend lo dice. */
export async function ponerMaquinaEnCaja(maquina, { localId, cajaId }) {
  if (maquina.tipo === 'libre') return assignExistingMpPos(cajaId, maquina.posId)
  if (maquina.tipo === 'otra') {
    await asignarCajaAMaquina(maquina.maquinaId, cajaId)
    return { pairing_status: 'paired' }
  }

  const fila = await registrarTerminal({ terminalId: maquina.terminalId, localId, nombre: maquina.nombre })
  if (String(fila?.caja_fisica_id) === String(cajaId)) return { pairing_status: 'paired' }
  if (!fila?.caja_fisica_id) return assignExistingMpPos(cajaId, fila.id)
  // El backend la dejó en otra caja del local (la primera): se pasa a la elegida.
  const { registradas = [] } = await listarMaquinasDelNegocio()
  const creada = registradas.find((m) => m.terminal_id === maquina.terminalId)
  if (!creada) throw new Error(NO_QUEDO_EN_LA_CAJA)
  await asignarCajaAMaquina(creada.id, cajaId)
  return { pairing_status: 'paired' }
}
