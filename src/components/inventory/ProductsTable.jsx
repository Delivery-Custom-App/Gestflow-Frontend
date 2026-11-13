import { useState } from 'react'
import { m, AnimatePresence } from 'framer-motion'
import { PackageMinus, History, Pencil, PackagePlus, ClipboardCheck, PlayCircle } from 'lucide-react'
import StockStatusBadge from './StockStatusBadge'
import { getStockAlertLevel } from './stockAlertUtils'

const ROW_CLASS =
  'border-b border-[hsl(var(--border))] transition-colors hover:bg-[hsl(var(--muted)/0.5)] data-[state=selected]:bg-[hsl(var(--accent))]'
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatCLPOrDash as formatClp } from '../../lib/formatCLP'
import { getCategoryTone } from '../../lib/categoryColor'
import { cn } from '@/lib/utils'

const COLUMNAS = 11

/**
 * «En venta» de un producto en este local (#176): la etiqueta al lado dice
 * «En venta» u «Oculto». Cambia solo el local (`/local-products/{id}`).
 */
export function InterruptorEnVenta({ nombre, enVenta, disabled = false, onCambiar }) {
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={enVenta}
        aria-label={`En venta ${nombre}`}
        disabled={disabled}
        onClick={onCambiar}
        className={cn(
          'relative isolate h-5 w-9 shrink-0 overflow-hidden rounded-full transition-colors disabled:opacity-50',
          enVenta ? 'bg-sky-500' : 'bg-[hsl(var(--muted))]',
        )}
      >
        <span className={cn(
          'pointer-events-none absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200',
          enVenta ? 'translate-x-4' : 'translate-x-0',
        )} />
      </button>
      <span className={cn('text-[11px] font-semibold', enVenta ? 'text-sky-700 dark:text-sky-300' : 'text-[hsl(var(--muted-foreground))]')}>
        {enVenta ? 'En venta' : 'Oculto'}
      </span>
    </span>
  )
}

const STATUS_LABEL = { OPTIMO: 'óptimo', BAJO: 'bajo', CRITICO: 'crítico' }
const NO_CATEGORY_VALUE = '__NONE__'

function ProductsTable({
  items,
  loading,
  error,
  currentPage,
  totalPages,
  totalCount = 0,
  pageSize = 10,
  onPageChange,
  onEmptyAction,
  onPatchStock,
  onPatchUnitCost,
  onPatchPrice,
  onPatchProductName,
  onPatchCategory,
  onDeleteItem,
  onRegistrar,
  onToggleEnVenta,
  onPasarAPlato,
  onQuitarDelMenu,
  togglingId = '',
  statusFilters = [],
  categoriesCatalog = [],
}) {
  const [editingRow, setEditingRow] = useState(null)
  const [nameDraft, setNameDraft] = useState('')
  const [maxStockDraft, setMaxStockDraft] = useState('')
  const [minStockDraft, setMinStockDraft] = useState('')
  const [criticalStockDraft, setCriticalStockDraft] = useState('')
  const [costDraft, setCostDraft] = useState('')
  const [priceDraft, setPriceDraft] = useState('')
  const [categoryDraft, setCategoryDraft] = useState(NO_CATEGORY_VALUE)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [otraAccion, setOtraAccion] = useState(false)

  // «Es un plato preparado» y «Quitar del menú» (#177): con confirmación, cierran el editor.
  const accionDelEditor = async (accion, pregunta) => {
    if (!editingRow || !accion || !window.confirm(pregunta)) return
    setOtraAccion(true)
    setFormError('')
    try {
      await accion(editingRow)
      closeEditModal()
    } catch (e) {
      setFormError(e?.message || 'No se pudo completar la acción.')
    } finally {
      setOtraAccion(false)
    }
  }

  const showPagination = !error && !loading && totalPages > 1
  const showCount = !error && !loading && totalCount > 0

  const closeEditModal = () => {
    setEditingRow(null)
    setNameDraft('')
    setMaxStockDraft('')
    setMinStockDraft('')
    setCriticalStockDraft('')
    setCostDraft('')
    setPriceDraft('')
    setCategoryDraft(NO_CATEGORY_VALUE)
    setFormError('')
    setConfirmDelete(false)
  }

  const openEditModal = (row) => {
    setEditingRow(row)
    setNameDraft(row.product_name || row.name || '')
    setMaxStockDraft(row.stock_max != null ? String(row.stock_max) : '')
    setMinStockDraft(String(row.stock_min ?? 0))
    setCriticalStockDraft(row.stock_critical != null ? String(row.stock_critical) : '')
    setCostDraft(String(Math.round(Number(row.unit_cost_clp ?? 0))))
    setPriceDraft(String(Math.round(Number(row.price ?? 0))))
    setCategoryDraft(row.category_id ? String(row.category_id) : NO_CATEGORY_VALUE)
    setFormError('')
  }

  const submitRowUpdate = async () => {
    if (!editingRow) return

    const newName      = nameDraft.trim()
    const maxStockValue = maxStockDraft.trim() === '' ? null : Number(maxStockDraft)
    const minStockValue = Number(minStockDraft)
    const criticalStockValue = criticalStockDraft.trim() === '' ? null : Number(criticalStockDraft)
    const unitCostValue = Number(costDraft)
    const priceValue = Number(priceDraft)

    if (!newName) { setFormError('El nombre no puede estar vacío.'); return }
    if (maxStockValue !== null && (!Number.isFinite(maxStockValue) || maxStockValue < 0)) {
      setFormError('El stock máximo debe ser un número válido mayor o igual a 0.'); return
    }
    if (!Number.isFinite(minStockValue) || minStockValue < 0) {
      setFormError('El stock mínimo debe ser un número válido mayor o igual a 0.'); return
    }
    if (criticalStockValue !== null && (!Number.isFinite(criticalStockValue) || criticalStockValue < 0)) {
      setFormError('El nivel crítico debe ser un número válido mayor o igual a 0.'); return
    }
    // El backend exige crítico ≤ mínimo (y la base, máximo ≥ mínimo).
    if (criticalStockValue !== null && criticalStockValue > minStockValue) {
      setFormError('El nivel crítico no puede ser mayor que el mínimo.'); return
    }
    if (maxStockValue !== null && maxStockValue > 0 && maxStockValue < minStockValue) {
      setFormError('El stock máximo no puede ser menor que el mínimo.'); return
    }
    if (!Number.isFinite(unitCostValue) || unitCostValue <= 0) {
      setFormError('El costo unitario debe ser un número válido mayor a 0.'); return
    }
    if (onPatchPrice && (!Number.isFinite(priceValue) || priceValue <= 0)) {
      setFormError('El precio de venta debe ser un número válido mayor a 0.'); return
    }

    const nextMaxStock   = maxStockValue !== null ? Math.floor(maxStockValue) : null
    const nextMinStock   = Math.floor(minStockValue)
    const nextUnitCost   = Math.round(unitCostValue)
    const currentName    = (editingRow.product_name || editingRow.name || '').trim()
    const currentMaxStock = editingRow.stock_max != null ? Number(editingRow.stock_max) : null
    const currentMinStock = Number(editingRow.stock_min ?? 0)
    const currentUnitCost = Math.round(Number(editingRow.unit_cost_clp ?? 0))

    setSaving(true)
    setFormError('')
    try {
      if (onPatchProductName && newName !== currentName) {
        await onPatchProductName(editingRow, newName)
      }

      const stockPatchBody = {}
      if (nextMaxStock !== null && nextMaxStock !== currentMaxStock) stockPatchBody.max_stock = nextMaxStock
      if (nextMinStock !== currentMinStock) stockPatchBody.min_stock = nextMinStock
      const currentCriticalStock = editingRow.stock_critical != null ? Number(editingRow.stock_critical) : null
      if (criticalStockValue !== null && Math.floor(criticalStockValue) !== currentCriticalStock) {
        stockPatchBody.critical_stock = Math.floor(criticalStockValue)
      }
      if (onPatchStock && Object.keys(stockPatchBody).length > 0) {
        await onPatchStock(editingRow, stockPatchBody)
      }

      if (onPatchUnitCost && nextUnitCost !== currentUnitCost) {
        await onPatchUnitCost(editingRow, nextUnitCost)
      }

      // #158: el precio de venta se cambia aquí (antes no había dónde).
      if (onPatchPrice && Math.round(priceValue) !== Math.round(Number(editingRow.price ?? 0))) {
        await onPatchPrice(editingRow, Math.round(priceValue))
      }

      const currentCategoryId = editingRow.category_id ? String(editingRow.category_id) : NO_CATEGORY_VALUE
      if (onPatchCategory && categoryDraft !== currentCategoryId) {
        await onPatchCategory(editingRow, categoryDraft === NO_CATEGORY_VALUE ? null : categoryDraft)
      }

      closeEditModal()
    } catch (e) {
      setFormError(e?.message || 'No se pudieron guardar los cambios.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {showCount ? (
        <p className="text-sm text-[hsl(var(--muted-foreground))]">
          {(() => {
            const from = items.length === 0 ? 0 : (currentPage - 1) * pageSize + 1
            const to = (currentPage - 1) * pageSize + items.length
            return `Mostrando ${from}–${to} de ${totalCount} producto${totalCount === 1 ? '' : 's'}`
          })()}
        </p>
      ) : null}

      <div className="rounded-md border border-[hsl(var(--border))] w-full">
        <Table className="w-full table-fixed text-xs">
          <TableHeader>
            <TableRow className="bg-[hsl(var(--muted)/0.4)]">
              <TableHead className="w-[15%] font-semibold">Producto</TableHead>
              <TableHead className="w-[7%] font-semibold text-right">Precio</TableHead>
              <TableHead className="w-[7%] font-semibold text-right">Costo</TableHead>
              <TableHead className="w-[5%] font-semibold text-right text-emerald-700">Actual</TableHead>
              <TableHead className="w-[5%] font-semibold text-right text-amber-600">Mín.</TableHead>
              <TableHead className="w-[5%] font-semibold text-right text-sky-600">Máx.</TableHead>
              <TableHead className="w-[5%] font-semibold text-right text-red-600">Crítico</TableHead>
              <TableHead className="w-[7%] font-semibold text-right">Val. total</TableHead>
              <TableHead className="w-[8%] font-semibold">Estado</TableHead>
              <TableHead className="w-[10%] font-semibold">En venta</TableHead>
              <TableHead className="w-[26%] font-semibold">Gestionar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {error ? (
              <TableRow>
                <TableCell colSpan={COLUMNAS} className="text-center text-[hsl(var(--destructive))] py-8">
                  {error}
                </TableCell>
              </TableRow>
            ) : null}
            {!error && loading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={`skel-${i}`}>
                    {Array.from({ length: COLUMNAS }).map((_, j) => (
                      <TableCell key={j}>
                        <Skeleton className="h-4 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : null}
            {!error && !loading && items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMNAS} className="py-12">
                  {statusFilters.length > 0 ? (
                    <div className="flex flex-col items-center gap-1 text-center">
                      <p className="font-semibold text-[hsl(var(--foreground))]">
                        Usted no cuenta con productos con estado{' '}
                        {statusFilters.map((s) => STATUS_LABEL[s] ?? s.toLowerCase()).join(' o ')}.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-center">
                      <p className="font-semibold text-[hsl(var(--foreground))]">
                        No hay productos registrados en este local.
                      </p>
                      <p className="text-sm text-[hsl(var(--muted-foreground))]">
                        Crea el primer producto para comenzar a gestionar inventario.
                      </p>
                      {onEmptyAction ? (
                        <Button type="button" className="mt-2" onClick={onEmptyAction}>
                          Crear primer producto
                        </Button>
                      ) : null}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ) : null}
            <AnimatePresence initial={false}>
            {!error && !loading
              ? items.map((row, index) => {
                  // Auditoría B-13: el nombre se muestra como está guardado («iPhone», «IPA»).
                  const display = (row.product_name || row.name || '').trim()
                  const stockCurrent = Number(row.stock_current ?? 0)
                  const unitCost = Number(row.unit_cost_clp ?? 0)
                  const total =
                    row.total_value != null && row.total_value !== ''
                      ? Number(row.total_value)
                      : stockCurrent * unitCost
                  const stockMin = row.stock_min == null ? '—' : String(row.stock_min)
                  const stockMax = row.stock_max == null ? '—' : String(row.stock_max)
                  const stockCritical = row.stock_critical == null ? '—' : String(row.stock_critical)
                  const sinRegistro = row.sin_registro === true
                  // El color del número sigue al mismo estado que la insignia.
                  const level = getStockAlertLevel(row)
                  const actualCls = level === 'critical' ? 'text-red-600 font-bold' : level === 'low' ? 'text-amber-600 font-semibold' : 'text-emerald-600 font-semibold'
                  const categoryTone = getCategoryTone({ id: row.category_id, name: row.category_name })
                  return (
                    <m.tr
                      key={row.inventory_id ?? row.product_id}
                      className={ROW_CLASS}
                      style={{ boxShadow: `inset 3px 0 0 ${categoryTone.rail}` }}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ delay: index * 0.03, duration: 0.2, ease: 'easeOut' }}
                    >
                      <TableCell>
                        <div className="font-bold truncate">{display || '—'}</div>
                        {row.category_name ? (
                          <span
                            className="mt-1 inline-flex max-w-full items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none"
                            style={{ backgroundColor: categoryTone.bg, borderColor: categoryTone.border, color: categoryTone.text }}
                          >
                            <span className="truncate">{row.category_name}</span>
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-semibold">{row.price != null ? formatClp(Number(row.price)) : '—'}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatClp(unitCost)}</TableCell>
                      <TableCell className={`text-right tabular-nums ${sinRegistro ? 'text-[hsl(var(--muted-foreground))]' : actualCls}`}>{sinRegistro ? '—' : stockCurrent}</TableCell>
                      <TableCell className="text-right tabular-nums text-amber-600 font-medium">{stockMin}</TableCell>
                      <TableCell className="text-right tabular-nums text-sky-600 font-medium">{stockMax}</TableCell>
                      <TableCell className="text-right tabular-nums text-red-600 font-medium">{stockCritical}</TableCell>
                      <TableCell className="text-right tabular-nums">{sinRegistro ? '—' : formatClp(total)}</TableCell>
                      <TableCell>
                        {sinRegistro
                          ? <span className="text-[11px] font-medium text-[hsl(var(--muted-foreground))]">Sin stock registrado</span>
                          : <StockStatusBadge row={row} />}
                      </TableCell>
                      <TableCell>
                        {onToggleEnVenta && row.local_product_id ? (
                          <InterruptorEnVenta nombre={display} enVenta={row.en_venta !== false}
                            disabled={togglingId === String(row.local_product_id)} onCambiar={() => onToggleEnVenta(row)} />
                        ) : (
                          <span className="text-[11px] text-[hsl(var(--muted-foreground))]" title="No está en el menú de este local">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {sinRegistro ? (
                          <Button type="button" variant="outline" size="sm" onClick={() => onRegistrar?.(row, 'empezar')}
                            className="h-7 px-2 text-xs gap-1">
                            <PlayCircle size={12} />
                            Empezar a controlar stock
                          </Button>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1">
                            {onRegistrar && (
                              <>
                                <Button type="button" variant="ghost" size="sm" onClick={() => onRegistrar(row, 'sumar')}
                                  aria-label={`Sumar unidades a ${display}`} title="Llegó mercadería: sumar unidades"
                                  className="h-7 px-2 text-xs gap-1 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))]">
                                  <PackagePlus size={12} />
                                  Sumar
                                </Button>
                                <Button type="button" variant="ghost" size="sm" onClick={() => onRegistrar(row, 'corregir')}
                                  aria-label={`Corregir conteo de ${display}`} title="El conteo físico no coincide: corregir"
                                  className="h-7 px-2 text-xs gap-1 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))]">
                                  <ClipboardCheck size={12} />
                                  Corregir
                                </Button>
                                <Button type="button" variant="ghost" size="sm" onClick={() => onRegistrar(row, 'merma')}
                                  aria-label={`Registrar merma de ${display}`} title="Se perdió o venció: registrar merma"
                                  className="h-7 px-2 text-xs gap-1 text-[hsl(var(--muted-foreground))] hover:text-red-600">
                                  <PackageMinus size={12} />
                                  Merma
                                </Button>
                                <Button type="button" variant="ghost" size="sm" onClick={() => onRegistrar(row, 'historial')}
                                  aria-label={`Historial de stock de ${display}`} title="Ver los movimientos del stock"
                                  className="h-7 px-2 text-xs gap-1 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))]">
                                  <History size={12} />
                                  Historial
                                </Button>
                              </>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditModal(row)}
                              className="h-7 px-2 text-xs gap-1 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))]"
                            >
                              <Pencil size={12} />
                              Editar
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </m.tr>
                  )
                })
              : null}
            </AnimatePresence>
          </TableBody>
        </Table>
      </div>

      {/* Edit drawer */}
      <div role="presentation"
        className={`fixed inset-0 bg-black/60 transition-opacity duration-300 ${
          editingRow ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        style={{ zIndex: 500 }}
        onClick={() => { if (!saving && !deleting) closeEditModal() }}
      />
      <div
        className={`fixed inset-y-0 right-0 w-full max-w-md bg-[hsl(var(--card))] shadow-2xl border-l border-[hsl(var(--border))] flex flex-col transform transition-transform duration-300 ease-in-out ${
          editingRow ? 'translate-x-0' : 'translate-x-full'
        }`}
        style={{ zIndex: 501 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[hsl(var(--border))] shrink-0">
          <div>
            <h2 className="text-base font-bold text-[hsl(var(--foreground))]">Editar producto</h2>
            {editingRow && (
              <p className="text-sm text-[hsl(var(--muted-foreground))] mt-0.5 font-medium">
                {editingRow.product_name || editingRow.name || 'Producto'}
              </p>
            )}
          </div>
          <button aria-label="Cerrar"
            type="button"
            onClick={closeEditModal}
            disabled={saving || deleting}
            className="rounded-lg p-2 hover:bg-[hsl(var(--muted))] transition-colors disabled:opacity-50"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[hsl(var(--muted-foreground))]"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 flex flex-col gap-5">
          {formError && (
            <p className="rounded-md bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-2.5" role="alert">
              {formError}
            </p>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="edit-name" className="text-sm font-semibold">Nombre</Label>
            <Input
              id="edit-name"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Nombre del producto"
              disabled={saving}
              className="h-10"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="edit-category" className="text-sm font-semibold">Categoría</Label>
            <Select value={categoryDraft} onValueChange={setCategoryDraft} disabled={saving}>
              <SelectTrigger id="edit-category" className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[600]">
                <SelectItem value={NO_CATEGORY_VALUE}>Ninguno</SelectItem>
                {categoriesCatalog.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {categoryDraft === NO_CATEGORY_VALUE ? (
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                Sin categoría, este producto no aparecerá disponible para seleccionar en el menú.
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-critical-stock" className="text-sm font-semibold">Nivel crítico</Label>
              <Input
                id="edit-critical-stock"
                type="number"
                min={0}
                placeholder="Sin definir"
                value={criticalStockDraft}
                onChange={(e) => setCriticalStockDraft(e.target.value)}
                disabled={saving}
                className="h-10"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-min-stock" className="text-sm font-semibold">Stock Mínimo</Label>
              <Input
                id="edit-min-stock"
                type="number"
                min={0}
                value={minStockDraft}
                onChange={(e) => setMinStockDraft(e.target.value)}
                disabled={saving}
                className="h-10"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-max-stock" className="text-sm font-semibold">Stock Máximo</Label>
              <Input
                id="edit-max-stock"
                type="number"
                min={0}
                placeholder="Sin límite"
                value={maxStockDraft}
                onChange={(e) => setMaxStockDraft(e.target.value)}
                disabled={saving}
                className="h-10"
              />
            </div>
            <p className="col-span-3 -mt-2 text-xs text-[hsl(var(--muted-foreground))]">
              En el mínimo el producto queda en estado bajo; en el nivel crítico, en crítico. El crítico no puede ser mayor que el mínimo.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {onPatchPrice && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-price" className="text-sm font-semibold">Precio de venta (CLP)</Label>
                <Input
                  id="edit-price"
                  type="number"
                  min={1}
                  step={1}
                  value={priceDraft}
                  onChange={(e) => setPriceDraft(e.target.value)}
                  disabled={saving}
                  className="h-10"
                />
              </div>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-cost" className="text-sm font-semibold">Costo Unitario (CLP)</Label>
              <Input
                id="edit-cost"
                type="number"
                min={1}
                step={1}
                value={costDraft}
                onChange={(e) => setCostDraft(e.target.value)}
                disabled={saving}
                className="h-10"
              />
            </div>
          </div>
          <p className="-mt-2 text-xs text-[hsl(var(--muted-foreground))]">
            El nombre, el precio, el costo y la categoría cambian en todos los locales del negocio. El stock actual cambia solo con Sumar, Corregir o Merma.
          </p>
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-[hsl(var(--border))] px-6 py-4 flex flex-col gap-3">
          {(onPasarAPlato || (onQuitarDelMenu && editingRow?.local_product_id)) && !confirmDelete && (
            <div className="flex flex-wrap gap-2">
              {onPasarAPlato && (
                <Button type="button" variant="outline" size="sm" disabled={saving || deleting || otraAccion}
                  onClick={() => accionDelEditor(onPasarAPlato, '¿Pasarlo a Platos preparados? Deja de llevar stock por unidades (vale para todos los locales).')}>
                  Es un plato preparado
                </Button>
              )}
              {onQuitarDelMenu && editingRow?.local_product_id && (
                <Button type="button" variant="outline" size="sm" disabled={saving || deleting || otraAccion}
                  className="border-red-200 text-red-600 hover:bg-red-50"
                  onClick={() => accionDelEditor(onQuitarDelMenu, '¿Quitarlo del menú de este local? El producto sigue existiendo en el negocio y en los otros locales.')}>
                  Quitar del menú
                </Button>
              )}
            </div>
          )}
          {confirmDelete && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-sm text-red-700 font-medium">
                ¿Eliminar del stock de este local? Se deja de controlar aquí; el producto sigue existiendo en el negocio y en los otros locales.
              </span>
              <div className="flex gap-2">
                <Button type="button" variant="destructive" size="sm" disabled={deleting}
                  onClick={async () => {
                    if (!editingRow || !onDeleteItem) return
                    setDeleting(true)
                    try { await onDeleteItem(editingRow); closeEditModal() }
                    catch (e) { setFormError(e?.message || 'No se pudo eliminar.'); setConfirmDelete(false) }
                    finally { setDeleting(false) }
                  }}>
                  {deleting ? 'Eliminando...' : 'Confirmar'}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                  No
                </Button>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <Button type="button" variant="outline" onClick={closeEditModal} disabled={saving || deleting}>
              Cancelar
            </Button>
            <div className="flex gap-2">
              {!confirmDelete && (
                <Button type="button" variant="destructive" disabled={saving || deleting || otraAccion}
                  onClick={() => setConfirmDelete(true)}>
                  Eliminar del stock del local
                </Button>
              )}
              <Button type="button" onClick={submitRowUpdate} disabled={saving || deleting || confirmDelete}>
                {saving ? 'Guardando...' : 'Guardar cambios'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {showPagination ? (
        <div className="flex items-center justify-center gap-3 mt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
          >
            Anterior
          </Button>
          <span className="text-sm text-[hsl(var(--muted-foreground))]">
            Página {currentPage} de {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
          >
            Siguiente
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export default ProductsTable
