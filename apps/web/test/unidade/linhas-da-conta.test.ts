import { describe, expect, it } from 'vitest'
import { linhasDaConta } from '../../src/telas/mapa/linhas-da-conta.js'

const rotulos = new Map([['lux-3h', 'Luxo 3h']])

describe('linhasDaConta', () => {
  it('nomeia base, excedente e pessoa extra; depois consumos e ajustes, com valores do motor', () => {
    const linhas = linhasDaConta({
      itens: [
        { tipo: 'base', linhaTarifaId: 'lux-3h', quantidade: 1, valorCentavos: 15000 },
        { tipo: 'excedente', linhaTarifaId: 'lux-3h', quantidade: 2, valorCentavos: 7500 },
        { tipo: 'pessoa_extra', linhaTarifaId: 'lux-3h', quantidade: 1, valorCentavos: 3000 },
      ],
      rotulos,
      consumos: [
        { id: 'c1', descricao: 'Água 500', quantidade: 2, totalCentavos: 1000, estornadoEm: null },
        { id: 'c2', descricao: 'Cerveja', quantidade: 1, totalCentavos: 1200, estornadoEm: '2026-12-10T15:00:00Z' },
      ],
      ajustes: [
        { id: 'a1', tipo: 'desconto', valorCentavos: 500 },
        { id: 'a2', tipo: 'acrescimo', valorCentavos: 200 },
      ],
    })
    expect(linhas.map((l) => [l.rotulo, l.valorCentavos])).toEqual([
      ['Luxo 3h', 15000],
      ['Excedente 2 ×', 7500],
      ['Pessoa extra 1 ×', 3000],
      ['Água 500 × 2', 1000],
      ['Cerveja × 1', 1200],
      ['Desconto', -500],
      ['Acréscimo', 200],
    ])
  })
  it('consumo estornado continua na lista, marcado, e não conta como valor da conta', () => {
    const linhas = linhasDaConta({
      itens: [],
      rotulos,
      consumos: [
        { id: 'c1', descricao: 'Água 500', quantidade: 2, totalCentavos: 1000, estornadoEm: null },
        { id: 'c2', descricao: 'Cerveja', quantidade: 1, totalCentavos: 1200, estornadoEm: '2026-12-10T15:00:00Z' },
      ],
      ajustes: [],
    })
    expect(linhas.map((l) => [l.rotulo, l.estornado])).toEqual([
      ['Água 500 × 2', false],
      ['Cerveja × 1', true],
    ])
  })
  it('linha base sem rótulo conhecido vira "Hospedagem"', () => {
    const [l] = linhasDaConta({
      itens: [{ tipo: 'base', linhaTarifaId: 'x', quantidade: 1, valorCentavos: 100 }],
      rotulos,
      consumos: [],
      ajustes: [],
    })
    expect(l!.rotulo).toBe('Hospedagem')
  })
})
