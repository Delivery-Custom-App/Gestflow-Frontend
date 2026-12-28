/** Auditoría S-02: lo que se imprime de una mesa no ejecuta el HTML que venga en los nombres. */
import { afterEach, describe, expect, it } from 'vitest'
import { openPrintWindow } from './orderPrint'

const CARGA = 'Brownie<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>'

afterEach(() => {
  document.querySelectorAll('iframe').forEach((f) => f.remove())
  delete window.__xss
})

describe('openPrintWindow', () => {
  it('escribe los nombres del producto y de la mesa como texto, no como HTML', () => {
    openPrintWindow({
      mesa: { name: 'Mesa 3<img src=x onerror="window.__xss=1">' },
      firstOrder: { id: 'abc12345-0000', guests: '2<b>x</b>' },
      allItems: [{ quantity: 1, item_name: CARGA, unit_price: 2200, total_price: 2200 }],
      subtotal: 1849,
      iva: 351,
      total: 2200,
    })

    const doc = document.querySelector('iframe').contentDocument
    expect(doc.querySelectorAll('img, script, b')).toHaveLength(0)
    expect(doc.body.textContent).toContain('Brownie<img src=x onerror="window.__xss=1">')
    expect(doc.body.textContent).toContain('Mesa 3<img')
    expect(window.__xss).toBeUndefined()
  })
})
