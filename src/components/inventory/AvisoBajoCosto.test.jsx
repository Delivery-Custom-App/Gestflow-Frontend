/** Auditoría B-13: precio bajo el costo se avisa sin bloquear. */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import AvisoBajoCosto from './AvisoBajoCosto'

describe('AvisoBajoCosto', () => {
  it('avisa cuando el precio es menor que el costo', () => {
    render(<AvisoBajoCosto precio="900" costo="1000" />)
    expect(screen.getByRole('status')).toHaveTextContent('Vas a vender bajo el costo.')
  })

  it.each([['1000', '1000'], ['1500', '1000'], ['', '1000'], ['900', ''], ['0', '1000']])(
    'precio %s y costo %s: no avisa', (precio, costo) => {
      render(<AvisoBajoCosto precio={precio} costo={costo} />)
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })
})
