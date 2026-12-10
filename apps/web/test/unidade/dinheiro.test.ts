import { describe, expect, it } from 'vitest'
import { digitarCentavos, formatarCentavos, lerCentavos } from '../../src/formato/dinheiro.js'

describe('formatarCentavos', () => {
  it.each([
    [0, 'R$ 0,00'],
    [5, 'R$ 0,05'],
    [123456, 'R$ 1.234,56'],
    [-1000, '-R$ 10,00'],
    [100000000, 'R$ 1.000.000,00'],
  ])('formata %i como %s', (entrada, saida) => {
    expect(formatarCentavos(entrada)).toBe(saida)
  })
})

describe('lerCentavos', () => {
  it.each([
    ['1.234,56', 123456],
    ['12', 1200],
    ['12,5', 1250],
    ['R$ 0,05', 5],
    ['', null],
    ['abc', null],
    ['1,234', null],
    ['-5', null],
  ])('le %j como %s', (entrada, saida) => {
    expect(lerCentavos(entrada)).toBe(saida)
  })
})

describe('digitarCentavos', () => {
  it('digito entra pela direita', () => {
    expect(digitarCentavos(0, '5')).toBe(5)
    expect(digitarCentavos(5, '0')).toBe(50)
    expect(digitarCentavos(50, '0')).toBe(500)
    expect(digitarCentavos(500, '0')).toBe(5000)
  })

  it('Backspace tira o ultimo digito e outras teclas nao mudam', () => {
    expect(digitarCentavos(5000, 'Backspace')).toBe(500)
    expect(digitarCentavos(12, 'a')).toBe(12)
  })

  it('respeita o teto de 100.000.000 centavos', () => {
    expect(digitarCentavos(99999999, '9')).toBe(99999999)
  })
})
