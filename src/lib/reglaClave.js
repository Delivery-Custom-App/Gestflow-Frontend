/**
 * Regla de una contraseña nueva (auditoría S-04). Es la misma que aplica el backend en
 * `POST /auth/change-password` (`validar_clave_nueva`): así la persona ve qué falta antes de
 * enviarla, en vez del 422 del servidor. También la exige `POST /users` al crear una cuenta.
 */
export const CLAVE_MINIMO = 8

// Las mismas del backend (`_CLAVES_COMUNES`), en minúsculas.
const CLAVES_COMUNES = new Set([
  '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000',
  'password', 'password1', 'password123', 'contraseña', 'contrasena', 'qwerty123',
  'qwertyui', 'abcd1234', 'abc12345', '12345678a', 'a1234567', 'gestflow1',
  'gestflow123', 'aunaro123', 'admin123', 'admin1234', 'demo1234', 'iloveyou',
])

/** El primer problema de la clave nueva, o null si sirve. `actual` es opcional. */
export function problemaDeClave(nueva, actual) {
  const clave = String(nueva || '')
  if (clave.length < CLAVE_MINIMO) return `La contraseña nueva necesita al menos ${CLAVE_MINIMO} caracteres`
  if (actual != null && clave === actual) return 'La contraseña nueva tiene que ser distinta de la actual'
  if (!/\p{L}/u.test(clave) || !/\d/.test(clave)) return 'La contraseña nueva debe tener al menos una letra y un número'
  if (CLAVES_COMUNES.has(clave.trim().toLowerCase())) return 'Esa contraseña es demasiado común: elige otra'
  return null
}

/**
 * Clave al azar que cumple la regla: siempre lleva al menos una letra y un número. Si el sorteo no los
 * trae, se sortea entera de nuevo (12 caracteres salían sin números cerca de 1 de cada 5 veces).
 */
export function claveAlAzar(alfabeto, largo = 12) {
  for (;;) {
    const valores = crypto.getRandomValues(new Uint32Array(largo))
    const clave = Array.from(valores, (v) => alfabeto[v % alfabeto.length]).join('')
    if (!problemaDeClave(clave)) return clave
  }
}
