import { describe, expect, it } from 'vitest'
import { aplicarEntrada, digitarCentavos, formatarCentavos, lerCentavos } from '../../src/formato/dinheiro.js'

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
    ['R$ 12', 1200],
    ['1.234', 123400],
    ['1.000.000', 100000000],
    ['', null],
    ['abc', null],
    ['1,234', null],
    ['-5', null],
    ['1234.567', null],
    ['1.23', null],
    ['1000001', null],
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
    expect(digitarCentavos(10000000, '0')).toBe(100000000)
    expect(digitarCentavos(10000000, '1')).toBe(10000000)
  })
})

describe('aplicarEntrada', () => {
  it('insertText de um digito entra pela direita', () => {
    expect(aplicarEntrada(0, 'insertText', '5')).toBe(5)
  })

  it('insertText com varios digitos aplica cada um', () => {
    expect(aplicarEntrada(0, 'insertText', '50')).toBe(50)
  })

  it('deleteContentBackward tira o ultimo digito', () => {
    expect(aplicarEntrada(5000, 'deleteContentBackward', null)).toBe(500)
  })

  it('insertText de letra nao muda o valor', () => {
    expect(aplicarEntrada(12, 'insertText', 'a')).toBe(12)
  })

  it('insertFromPaste le o texto colado com lerCentavos', () => {
    expect(aplicarEntrada(0, 'insertFromPaste', '1.234,56')).toBe(123456)
  })

  it('insertFromPaste invalido nao muda o valor', () => {
    expect(aplicarEntrada(1200, 'insertFromPaste', 'abc')).toBe(1200)
  })
})
