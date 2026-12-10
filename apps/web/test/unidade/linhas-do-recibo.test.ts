import { describe, expect, it } from 'vitest'
import { linhasDoRecibo } from '../../src/telas/mapa/linhas-da-conta.js'

const rotulos = new Map([['lux-3h', 'Luxo 3h']])
// o servidor encerrou com 1 hora excedente a mais do que a tela tinha visto
const itens = [
  { tipo: 'base' as const, linhaTarifaId: 'lux-3h', quantidade: 1, valorCentavos: 15000 },
  { tipo: 'excedente' as const, linhaTarifaId: 'lux-3h', quantidade: 1, valorCentavos: 2500 },
]
const agua = { id: 'c1', descricao: 'Água 500', quantidade: 2, totalCentavos: 1000, estornadoEm: null }
const cerveja = { id: 'c2', descricao: 'Cerveja', quantidade: 1, totalCentavos: 1200, estornadoEm: '2026-12-10T15:00:00Z' }
const soma = (l: { valorCentavos: number; estornado: boolean }[]) => l.filter((x) => !x.estornado).reduce((s, x) => s + x.valorCentavos, 0)

describe('linhasDoRecibo', () => {
  it('usa itens do servidor e consumos/ajustes relidos; as linhas somam o Total', () => {
    const linhas = linhasDoRecibo({
      itens,
      rotulos,
      consumos: [agua, cerveja],
      ajustes: [{ id: 'a1', tipo: 'desconto', valorCentavos: 500 }],
      totalCentavos: 18000,
    })
    expect(linhas.map((l) => l.rotulo)).toEqual(['Luxo 3h', 'Excedente 1 ×', 'Água 500 × 2', 'Cerveja × 1', 'Desconto'])
    expect(soma(linhas)).toBe(18000)
  })

  it('consumo lançado depois do que a tela viu entra, porque vem da releitura', () => {
    const outro = { id: 'c3', descricao: 'Refrigerante', quantidade: 1, totalCentavos: 800, estornadoEm: null }
    const linhas = linhasDoRecibo({ itens, rotulos, consumos: [agua, outro], ajustes: [], totalCentavos: 19300 })
    expect(linhas.map((l) => l.rotulo)).toContain('Refrigerante × 1')
    expect(soma(linhas)).toBe(19300)
  })

  it('releitura falhou: uma linha agregada "Consumos e ajustes" completa o Total', () => {
    const linhas = linhasDoRecibo({ itens, rotulos, consumos: null, ajustes: null, totalCentavos: 18000 })
    expect(linhas.map((l) => [l.rotulo, l.valorCentavos])).toEqual([
      ['Luxo 3h', 15000],
      ['Excedente 1 ×', 2500],
      ['Consumos e ajustes', 500],
    ])
  })

  it('itens relidos que não somam o Total também caem no agregado', () => {
    const linhas = linhasDoRecibo({ itens, rotulos, consumos: [agua], ajustes: [], totalCentavos: 19999 })
    expect(linhas.map((l) => l.rotulo)).toEqual(['Luxo 3h', 'Excedente 1 ×', 'Consumos e ajustes'])
    expect(soma(linhas)).toBe(19999)
  })
})
