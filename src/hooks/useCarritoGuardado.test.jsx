/** Auditoría C-07: recargar la venta directa no pierde el carrito. */
import { afterEach, describe, expect, it } from 'vitest'
import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import { claveCarrito, useCarritoGuardado } from './useCarritoGuardado'

function Carrito({ localId = 'l1', turnoId = 't1' }) {
  const [qtys, setQtys] = useState({})
  useCarritoGuardado(claveCarrito(localId, turnoId), qtys, setQtys)
  return (
    <div>
      <p data-testid="carrito">{JSON.stringify(qtys)}</p>
      <button type="button" onClick={() => setQtys((q) => ({ ...q, p1: (q.p1 || 0) + 1 }))}>agregar</button>
      <button type="button" onClick={() => setQtys({})}>vaciar</button>
    </div>
  )
}

afterEach(() => { window.sessionStorage.clear() })

describe('useCarritoGuardado', () => {
  it('al volver a montar (recarga) recupera el carrito del mismo local y turno', () => {
    const { unmount } = render(<Carrito />)
    act(() => { screen.getByText('agregar').click() })
    act(() => { screen.getByText('agregar').click() })
    unmount()
    render(<Carrito />)
    expect(screen.getByTestId('carrito')).toHaveTextContent('{"p1":2}')
  })

  it('otro turno empieza con el carrito vacío', () => {
    const { unmount } = render(<Carrito />)
    act(() => { screen.getByText('agregar').click() })
    unmount()
    render(<Carrito turnoId="t2" />)
    expect(screen.getByTestId('carrito')).toHaveTextContent('{}')
  })

  it('al vaciar el carrito (venta cobrada) se borra lo guardado', () => {
    render(<Carrito />)
    act(() => { screen.getByText('agregar').click() })
    expect(window.sessionStorage.getItem('gestflow-carrito:l1:t1')).toBe('{"p1":1}')
    act(() => { screen.getByText('vaciar').click() })
    expect(window.sessionStorage.getItem('gestflow-carrito:l1:t1')).toBeNull()
  })

  it('sin turno todavía no guarda nada', () => {
    render(<Carrito turnoId={null} />)
    act(() => { screen.getByText('agregar').click() })
    expect(window.sessionStorage.length).toBe(0)
  })
})
