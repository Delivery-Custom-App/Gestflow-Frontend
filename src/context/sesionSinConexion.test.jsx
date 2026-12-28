/**
 * Auditoría C-01: si al abrir la app el servidor no responde, la sesión guardada no se borra.
 * Antes, una caída breve (503 o sin red) al recargar mandaba al login y había que volver a entrar.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { fetchCurrentUser, MENSAJE_SERVIDOR_NO_RESPONDE } from '../lib/authClient'
import { AppAuthProvider, useAuth } from './AuthContext'

const respuesta = (status, body = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: () => Promise.resolve(body),
})

const USUARIO = { id: 'u1', email: 'a@b.cl', role: 'ADMIN_NEGOCIO' }

beforeEach(() => {
  window.localStorage.setItem('gestflow-auth-token', 'TOKEN')
  window.localStorage.setItem('gestflow-auth-user', JSON.stringify(USUARIO))
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('fetchCurrentUser', () => {
  it('con 401 devuelve null: la sesión ya no sirve', async () => {
    fetch.mockResolvedValue(respuesta(401))
    expect(await fetchCurrentUser('TOKEN')).toBeNull()
  })

  it('con 503 lanza un error reintentable, sin borrar nada', async () => {
    fetch.mockResolvedValue(respuesta(503))
    const err = await fetchCurrentUser('TOKEN').catch((e) => e)
    expect(err.reintentable).toBe(true)
    expect(err.message).toBe(MENSAJE_SERVIDOR_NO_RESPONDE)
  })

  it('sin red lanza un error reintentable', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    const err = await fetchCurrentUser('TOKEN').catch((e) => e)
    expect(err.reintentable).toBe(true)
    expect(err.isNetworkError).toBe(true)
  })
})

function Estado() {
  const { user, sinConexion, appLoading, reintentarSesion } = useAuth()
  if (appLoading) return <p>cargando</p>
  return (
    <div>
      <p>{sinConexion ? 'sin-conexion' : user ? `usuario:${user.email}` : 'login'}</p>
      <button type="button" onClick={reintentarSesion}>reintentar</button>
    </div>
  )
}

describe('AppAuthProvider · revisar la sesión al abrir la app', () => {
  it('con el servidor caído conserva la sesión y avisa', async () => {
    fetch.mockResolvedValue(respuesta(503))
    render(<AppAuthProvider><Estado /></AppAuthProvider>)
    expect(await screen.findByText('sin-conexion', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(window.localStorage.getItem('gestflow-auth-token')).toBe('TOKEN')
  })

  it('cuando el servidor vuelve, entra sin pedir la clave', async () => {
    fetch.mockResolvedValue(respuesta(503))
    render(<AppAuthProvider><Estado /></AppAuthProvider>)
    await screen.findByText('sin-conexion', {}, { timeout: 3000 })

    fetch.mockResolvedValue(respuesta(200, USUARIO))
    await act(async () => { screen.getByRole('button', { name: 'reintentar' }).click() })
    expect(await screen.findByText('usuario:a@b.cl')).toBeInTheDocument()
  })

  it('auditoría E-06: con la sesión válida entra sin la espera fija de 600 ms', async () => {
    fetch.mockResolvedValue(respuesta(200, USUARIO))
    const inicio = performance.now()
    render(<AppAuthProvider><Estado /></AppAuthProvider>)
    await screen.findByText('usuario:a@b.cl', {}, { timeout: 2000 })
    expect(performance.now() - inicio).toBeLessThan(500)
  })

  it('con 401 sí borra la sesión y va al login, como antes', async () => {
    fetch.mockResolvedValue(respuesta(401))
    render(<AppAuthProvider><Estado /></AppAuthProvider>)
    expect(await screen.findByText('login', {}, { timeout: 3000 })).toBeInTheDocument()
    await waitFor(() => expect(window.localStorage.getItem('gestflow-auth-token')).toBeNull())
  })
})
