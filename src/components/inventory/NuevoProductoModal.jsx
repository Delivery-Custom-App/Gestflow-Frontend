import { useEffect, useState } from 'react'
import { apiRequest } from '../../lib/apiClient'
import {
  postCategory,
  postInventoryNewProduct,
} from '../../lib/inventoryApi'
import CategoryTypeaheadField from './CategoryTypeaheadField'
import InterruptorSePrepara from './InterruptorSePrepara'
import { modoDeStock } from '../../lib/tipoProducto'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { X, Package } from 'lucide-react'
import AvisoBajoCosto from './AvisoBajoCosto'

const numInputCls =
  'h-9 w-full rounded-md border border-[hsl(var(--border))] px-3 text-sm shadow-sm ' +
  'focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary)/0.3)] ' +
  '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

/**
 * Nuevo producto (#177). Con `platoPreparado` abre como «Nuevo plato preparado»:
 * se prepara y no pide stock.
 */
function NuevoProductoModal({ open, localId, onClose, onSuccess, platoPreparado = false }) {
  const [submitting,       setSubmitting]       = useState(false)
  const [error,            setError]            = useState('')
  const [productName,      setProductName]      = useState('')
  const [categoryName,     setCategoryName]     = useState('')
  const [currentStock,     setCurrentStock]     = useState('0')
  const [minStock,         setMinStock]         = useState('0')
  const [maxStock,         setMaxStock]         = useState('0')
  const [criticalStock,    setCriticalStock]    = useState('')
  const [unitCost,         setUnitCost]         = useState('')
  const [price,            setPrice]            = useState('')
  const [enVenta,          setEnVenta]          = useState(true)
  const [prepara,          setPrepara]          = useState(platoPreparado)
  const [categories,       setCategories]       = useState([])
  const [catsLoading,      setCatsLoading]      = useState(false)


  useEffect(() => {
    if (!open || !localId) { setCategories([]); return }
    setCatsLoading(true)
    apiRequest(`/categories?local_id=${localId}`)
      .then((data) => setCategories(Array.isArray(data) ? data : []))
      .catch(() => setCategories([]))
      .finally(() => setCatsLoading(false))
  }, [open, localId])

  const onlyDigits = (val) => val.replace(/\D/g, '')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const cost = Number(unitCost)
    const precio = Number(price)
    if (!productName.trim())                    { setError('Ingresa el nombre del producto.'); return }
    if (!categoryName.trim())                   { setError('Escribe la categoría y pulsa Enter para confirmarla.'); return }
    if (!Number.isFinite(precio) || precio <= 0) { setError('El precio de venta debe ser mayor que 0.'); return }
    if (!Number.isFinite(cost) || cost <= 0)    { setError('El costo unitario debe ser mayor que 0.'); return }
    // El backend exige crítico ≤ mínimo.
    if (!prepara && criticalStock !== '' && Number(criticalStock) > (Number(minStock) || 0)) {
      setError('El nivel crítico no puede ser mayor que el mínimo.')
      return
    }
    // Máximo en 0 = sin máximo. Uno menor que el mínimo lo rechaza la base (antes salía como "Sin conexión").
    const maximo = Number(maxStock) || 0
    if (!prepara && maximo > 0 && maximo < (Number(minStock) || 0)) {
      setError('El stock máximo no puede ser menor que el mínimo. Déjalo en 0 si no tiene máximo.')
      return
    }

    setSubmitting(true)
    try {
      await postInventoryNewProduct(localId, {
        productName: productName.trim(),
        category:    categoryName.trim(),
        // Si se prepara no lleva stock: las cantidades no se piden ni se envían.
        ...(prepara ? {} : {
          currentStock: Number(currentStock) || 0,
          minStock:     Number(minStock)     || 0,
          maxStock:     Number(maxStock)     || null,
          ...(criticalStock !== '' ? { criticalStock: Number(criticalStock) } : {}),
        }),
        price:        Math.round(precio),
        unitCost:     Math.round(cost),
        enVenta,
        stock_deduction_mode: modoDeStock(prepara),
      })
      onSuccess?.()
      resetForm()
      onClose?.()
    } catch (err) {
      setError(err?.message || 'No se pudo crear el producto.')
    } finally {
      setSubmitting(false)
    }
  }

  /** Deja el formulario vacío para la próxima apertura (todos los cierres pasan por aquí). */
  const resetForm = () => {
    setError('')
    setProductName('')
    setCategoryName('')
    setPrepara(platoPreparado)
    setCurrentStock('0')
    setMinStock('0')
    setMaxStock('0')
    setCriticalStock('')
    setUnitCost('')
    setPrice('')
    setEnVenta(true)
  }

  const handleClose = () => {
    if (submitting) return
    resetForm()
    onClose?.()
  }

  return (
    <>
      {/* Overlay */}
      <div role="presentation"
        className={`fixed inset-0 bg-black/60 transition-opacity duration-300 ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        style={{ zIndex: 500 }}
        onClick={handleClose}
      />

      {/* Drawer panel */}
      <div
        className={`fixed inset-y-0 right-0 w-full max-w-lg bg-[hsl(var(--card))] shadow-2xl border-l border-[hsl(var(--border))] flex flex-col transform transition-transform duration-300 ease-in-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        style={{ zIndex: 501 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[hsl(var(--border))] shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[hsl(var(--primary)/0.1)]">
              <Package className="h-4 w-4 text-[hsl(var(--primary))]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[hsl(var(--foreground))]">{platoPreparado ? 'Nuevo plato preparado' : 'Nuevo producto'}</h2>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">Ingrese los datos del producto</p>
            </div>
          </div>
          <button aria-label="Cerrar"
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="rounded-lg p-2 hover:bg-[hsl(var(--muted))] transition-colors disabled:opacity-50"
          >
            <X className="h-4 w-4 text-[hsl(var(--muted-foreground))]" />
          </button>
        </div>

        {/* Scrollable form body */}
        <form id="np-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto flex flex-col gap-5 px-6 py-6">

          {error && (
            <p className="rounded-md bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2" role="alert">
              {error}
            </p>
          )}
          {/* Nombre + Categoría */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="np-name">Nombre <span className="text-red-500">*</span></Label>
              <Input
                id="np-name"
                value={productName}
                onChange={(ev) => setProductName(ev.target.value)}
                placeholder="Ingrese datos"
                required
                disabled={submitting}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="np-category">Categoría <span className="text-red-500">*</span></Label>
              {catsLoading ? (
                <p className="text-xs text-[hsl(var(--muted-foreground))] py-2">Cargando categorías…</p>
              ) : (
                <CategoryTypeaheadField
                  id="np-category"
                  categories={categories}
                  value={categoryName}
                  onConfirm={async (name) => {
                    setCategoryName(name)
                    if (!name || !localId) return
                    const exists = categories.some(
                      (c) => c.name.toLowerCase() === name.toLowerCase()
                    )
                    if (!exists) {
                      try {
                        const created = await postCategory({ local_id: localId, name, is_active: true })
                        setCategories((prev) => [...prev, created])
                      } catch { /* no crítico */ }
                    }
                  }}
                  disabled={submitting}
                />
              )}
            </div>
          </div>

          <InterruptorSePrepara id="np-se-prepara" checked={prepara} onChange={setPrepara} disabled={submitting} />

          {/* Formato, precio de venta y costo unitario. El stock se lleva solo por unidades (sin kg, g, L ni ml). */}
          <div className="grid grid-cols-3 gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-[hsl(var(--foreground))]">Formato</span>
              <p className="flex h-9 items-center rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.4)] px-3 text-sm text-[hsl(var(--foreground))]">
                Unidad
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="np-price">Precio de venta (CLP) <span className="text-red-500">*</span></Label>
              <input
                id="np-price"
                type="text"
                inputMode="numeric"
                value={price}
                onChange={(ev) => setPrice(onlyDigits(ev.target.value))}
                placeholder="0"
                required
                disabled={submitting}
                className={numInputCls}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="np-unit-cost">Costo unitario (CLP) <span className="text-red-500">*</span></Label>
              <input
                id="np-unit-cost"
                type="text"
                inputMode="numeric"
                value={unitCost}
                onChange={(ev) => setUnitCost(onlyDigits(ev.target.value))}
                placeholder="0"
                required
                disabled={submitting}
                className={numInputCls}
              />
            </div>
          </div>
          <AvisoBajoCosto precio={price} costo={unitCost} />

          {/* Niveles de stock: solo para lo que se cuenta por unidades. */}
          {!prepara && (
          <fieldset className="border border-[hsl(var(--border))] rounded-lg px-4 pb-4 pt-2">
            <legend className="text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wide px-1">
              Stock en este local
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="np-stock-current">Actual</Label>
                <input
                  id="np-stock-current"
                  type="text"
                  inputMode="numeric"
                  value={currentStock}
                  onChange={(ev) => setCurrentStock(onlyDigits(ev.target.value))}
                  disabled={submitting}
                  className={numInputCls}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="np-stock-min">Mínimo</Label>
                <input
                  id="np-stock-min"
                  type="text"
                  inputMode="numeric"
                  value={minStock}
                  onChange={(ev) => setMinStock(onlyDigits(ev.target.value))}
                  disabled={submitting}
                  className={numInputCls}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="np-stock-max">Máximo</Label>
                <input
                  id="np-stock-max"
                  type="text"
                  inputMode="numeric"
                  value={maxStock}
                  onChange={(ev) => setMaxStock(onlyDigits(ev.target.value))}
                  disabled={submitting}
                  className={numInputCls}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="np-stock-critical">Nivel crítico</Label>
                <input
                  id="np-stock-critical"
                  type="text"
                  inputMode="numeric"
                  value={criticalStock}
                  onChange={(ev) => setCriticalStock(onlyDigits(ev.target.value))}
                  placeholder="Sin definir"
                  disabled={submitting}
                  className={numInputCls}
                />
              </div>
            </div>
            <p className="mt-2 text-xs text-[hsl(var(--muted-foreground))]">
              En el mínimo el producto queda en estado bajo; en el nivel crítico, en crítico. Máximo en 0: sin máximo.
            </p>
          </fieldset>
          )}

          <label htmlFor="np-en-venta" className="flex items-start gap-3 rounded-lg border border-[hsl(var(--border))] px-4 py-3">
            <input id="np-en-venta" type="checkbox" checked={enVenta} onChange={(ev) => setEnVenta(ev.target.checked)}
              disabled={submitting} className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" />
            <span>
              <span className="block text-sm font-semibold text-[hsl(var(--foreground))]">En venta en este local</span>
              <span className="block text-xs text-[hsl(var(--muted-foreground))]">
                Aparece en la carta de Mesas y Venta directa. Apagado, queda guardado pero oculto.
              </span>
            </span>
          </label>

        </form>

        {/* Footer */}
        <div className="shrink-0 border-t border-[hsl(var(--border))] px-6 py-4 flex gap-2 justify-end">
          <Button type="button" variant="outline" onClick={handleClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" form="np-form" disabled={submitting}>
            {submitting ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </div>
    </>
  )
}

export default NuevoProductoModal
