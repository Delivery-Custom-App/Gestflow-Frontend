/** Auditoría C-05: el botón del aviso sin conexión dice lo que hace (comprobar) y avisa el resultado. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import NetworkErrorModal from './NetworkErrorModal'

const avisar = (method = 'POST') => act(() => {
  window.dispatchEvent(new CustomEvent('api:network-error', { detail: { method } }))
})

beforeEach(() => { vi.stubGlobal('fetch', vi.fn()) })
afterEach(() => { vi.unstubAllGlobals() })

describe('NetworkErrorModal', () => {
  it('con conexión de vuelta avisa que hay que repetir la acción, sin cerrar solo', async () => {
    fetch.mockResolvedValue({ ok: true, status: 200 })
    const user = userEvent.setup()
    render(<NetworkErrorModal />)
    avisar()
    expect(screen.getByText('La acción no se completó.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Comprobar conexión' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Ya hay conexión: vuelve a intentar la acción.')
    expect(screen.getByText('Sin conexión')).toBeInTheDocument()
  })

  it('sin conexión lo dice', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    const user = userEvent.setup()
    render(<NetworkErrorModal />)
    avisar('GET')
    await user.click(screen.getByRole('button', { name: 'Comprobar conexión' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Todavía no hay conexión con el servidor.')
  })

  it('el texto va en tú, no en vos', () => {
    render(<NetworkErrorModal />)
    avisar()
    expect(screen.getByText(/Revisa tu conexión a internet y vuelve a intentarlo/)).toBeInTheDocument()
    expect(screen.queryByText(/Verificá|volvé|contactá/)).not.toBeInTheDocument()
  })
})
