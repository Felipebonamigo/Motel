import { describe, expect, it } from 'vitest'
import {
  diferenca,
  paraComando,
  podeEncerrar,
  recebidoEfetivo,
  restante,
  trocoTotal,
  type LinhaPagamento,
} from '../../src/telas/mapa/pagamentos.js'

const linha = (
  id: string,
  forma: LinhaPagamento['forma'],
  valorCentavos: number,
  recebidoCentavos = valorCentavos,
): LinhaPagamento => ({
  id,
  forma,
  valorCentavos,
  recebidoCentavos,
})
const pix5000 = linha('a', 'pix', 5000)
const dinheiro = linha('b', 'dinheiro', 3200, 5000)

describe('restante', () => {
  it('é o que falta para o total e nunca fica negativo', () => {
    expect(restante(8200, [pix5000])).toBe(3200)
    expect(restante(8200, [pix5000, dinheiro])).toBe(0)
    expect(restante(8200, [linha('c', 'pix', 9000)])).toBe(0)
    expect(restante(8200, [])).toBe(8200)
  })
})

describe('diferenca', () => {
  it('é positiva quando falta, negativa quando sobra e zero quando fecha', () => {
    expect(diferenca(8200, [pix5000])).toBe(3200)
    expect(diferenca(8200, [pix5000, dinheiro])).toBe(0)
    expect(diferenca(8200, [linha('c', 'pix', 9000)])).toBe(-800)
  })
})

describe('trocoTotal', () => {
  it('só conta dinheiro', () => {
    expect(trocoTotal([pix5000, dinheiro])).toBe(1800)
    expect(trocoTotal([pix5000])).toBe(0)
    expect(trocoTotal([linha('c', 'credito', 8200, 9000)])).toBe(0)
  })
  it('soma o troco de mais de uma linha em dinheiro', () => {
    expect(
      trocoTotal([linha('a', 'dinheiro', 1000, 2000), linha('b', 'dinheiro', 500, 1000)]),
    ).toBe(1500)
  })
})

describe('podeEncerrar', () => {
  it('só habilita quando a soma dos valores é o total', () => {
    expect(podeEncerrar(8200, [pix5000])).toBe(false)
    expect(podeEncerrar(8200, [pix5000, dinheiro])).toBe(true)
    expect(podeEncerrar(8200, [linha('c', 'pix', 9000)])).toBe(false)
  })
  it('recusa recebido diferente do valor fora de dinheiro', () => {
    expect(podeEncerrar(8200, [linha('c', 'credito', 8200, 9000)])).toBe(false)
    expect(podeEncerrar(8200, [linha('c', 'debito', 8200, 8000)])).toBe(false)
  })
  it('recusa recebido menor que o valor em dinheiro e valor zero', () => {
    expect(podeEncerrar(8200, [linha('c', 'dinheiro', 8200, 8000)])).toBe(false)
    expect(podeEncerrar(8200, [linha('a', 'pix', 8200), linha('b', 'pix', 0)])).toBe(false)
  })
  it('total 0 aceita lista vazia, mas não pagamento', () => {
    expect(podeEncerrar(0, [])).toBe(true)
    expect(podeEncerrar(0, [pix5000])).toBe(false)
  })
})

describe('recebidoEfetivo', () => {
  it('fora de dinheiro é sempre o valor', () => {
    expect(recebidoEfetivo('pix', 5000, 9000)).toBe(5000)
  })
  it('em dinheiro, 0 digitado significa valor exato', () => {
    expect(recebidoEfetivo('dinheiro', 6000, 0)).toBe(6000)
    expect(recebidoEfetivo('dinheiro', 6000, 10000)).toBe(10000)
    expect(recebidoEfetivo('dinheiro', 6000, 3000)).toBe(3000)
  })
})

describe('paraComando', () => {
  it('leva id, forma, valor e recebido de cada linha', () => {
    expect(paraComando([pix5000, dinheiro])).toEqual([
      { id: 'a', forma: 'pix', valorCentavos: 5000, recebidoCentavos: 5000 },
      { id: 'b', forma: 'dinheiro', valorCentavos: 3200, recebidoCentavos: 5000 },
    ])
  })
})
