/**
 * Auditoría B-02: las propinas se ven en los resúmenes de caja. La de efectivo queda en la caja (el
 * backend ya la suma al efectivo esperado); la de tarjeta llega con el cobro.
 */
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { filasDePropinas, propinasDelResumen, sumarPropinas, textoPropinas } from './propinas'
import { armarResumenCierre } from './cierreCaja'
import { comprobanteCierreHtml } from './comprobanteCierre'
import ResumenCierre from '../components/turno/ResumenCierre'

const CON_PROPINAS = {
  monto_apertura: '5000.00', ingresos_manuales: '0.00', total_egresos: '0.00', efectivo_esperado: '7200.00',
  propinas_por_medio: { efectivo: '200.00', tarjeta: '100.00', transferencia: '0.00', otros: '0.00' },
  total_propinas: '300.00',
}
const dinero = (n) => `$${n}`

describe('propinasDelResumen', () => {
  it('lee las propinas por medio y el total', () => {
    expect(propinasDelResumen(CON_PROPINAS)).toEqual({ efectivo: 200, tarjeta: 100, transferencia: 0, otros: 0, total: 300 })
  })

  it('sin el dato (backend anterior) devuelve null', () => {
    expect(propinasDelResumen({ efectivo_esperado: '7000.00' })).toBeNull()
    expect(propinasDelResumen(null)).toBeNull()
  })

  it('sin total_propinas lo calcula con los medios', () => {
    expect(propinasDelResumen({ propinas_por_medio: { efectivo: '200', tarjeta: '100' } }).total).toBe(300)
  })

  it('suma varios resúmenes y devuelve null si ninguno trae propinas', () => {
    expect(sumarPropinas([CON_PROPINAS, CON_PROPINAS]).total).toBe(600)
    expect(sumarPropinas([{}, null])).toBeNull()
  })

  it('solo muestra los medios con propina', () => {
    const p = propinasDelResumen(CON_PROPINAS)
    expect(filasDePropinas(p).map((f) => f.medio)).toEqual(['efectivo', 'tarjeta'])
    expect(textoPropinas(p, dinero)).toBe('Efectivo $200 · Tarjeta $100')
    expect(filasDePropinas(null)).toEqual([])
  })
})

describe('el cierre muestra las propinas', () => {
  it('la pantalla del resumen del cierre tiene una línea por medio con propina', () => {
    render(<ResumenCierre resumen={armarResumenCierre({ resumen: CON_PROPINAS, movimientos: [], contado: 7200 })} />)
    const resumen = screen.getByRole('region', { name: 'Resumen del cierre' })
    expect(within(resumen).getByText('Propinas en efectivo (en la caja)')).toBeInTheDocument()
    expect(screen.getByTestId('resumen-propinas-efectivo')).toHaveTextContent('200')
    expect(screen.getByTestId('resumen-propinas-tarjeta')).toHaveTextContent('100')
    expect(screen.queryByTestId('resumen-propinas-transferencia')).not.toBeInTheDocument()
  })

  it('sin propinas no agrega líneas', () => {
    render(<ResumenCierre resumen={armarResumenCierre({ resumen: { ...CON_PROPINAS, propinas_por_medio: { efectivo: '0', tarjeta: '0' }, total_propinas: '0' } })} />)
    expect(screen.queryByText(/Propinas/)).not.toBeInTheDocument()
  })

  it('el comprobante también las lleva', () => {
    const html = comprobanteCierreHtml({ caja: 'Caja 1', tipo: 'fisica', resumen: armarResumenCierre({ resumen: CON_PROPINAS, movimientos: [], contado: 7200 }) })
    expect(html).toContain('Propinas en efectivo (en la caja)')
    expect(html).toContain('Propinas: tarjeta')
  })
})
