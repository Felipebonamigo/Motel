import { describe, expect, test } from 'vitest'
import { calcularDesvio } from '../../src/dados/relogio.js'

describe('calcularDesvio', () => {
  test('servidor 10 s adiante, requisicao de 2 s: desvio 9000 ms (usa o ponto medio)', () => {
    const t0 = Date.parse('2026-12-01T17:00:00.000Z')
    const t1 = Date.parse('2026-12-01T17:00:02.000Z')
    expect(calcularDesvio('2026-12-01T17:00:10.000Z', t0, t1)).toBe(9000)
  })

  test('servidor atras do relogio local: desvio negativo', () => {
    const t0 = Date.parse('2026-12-01T17:00:10.000Z')
    const t1 = Date.parse('2026-12-01T17:00:10.000Z')
    expect(calcularDesvio('2026-12-01T17:00:00.000Z', t0, t1)).toBe(-10000)
  })

  test('resposta sem instante valido: erro (a medicao falha e o desvio anterior fica)', () => {
    expect(() => calcularDesvio('lixo', 0, 0)).toThrow()
  })
})
