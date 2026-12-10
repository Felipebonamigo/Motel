import type { ConteudoTabela } from '@gestor/contratos'
import { describe, expect, it } from 'vitest'
import { calcularPrevia } from '../../src/dados/previa.js'

const motel = { fuso: 'America/Sao_Paulo', congelamentoMin: 15 }
const conteudo: ConteudoTabela = {
  datasEspeciais: [],
  categorias: [{ id: 'lux', nome: 'Luxo', pessoasIncluidas: 2, pessoaExtra: { tipo: 'fixo', valorCentavos: 3000 } }],
  linhas: [
    {
      id: 'lux-3h',
      categoriaId: 'lux',
      modalidade: 'periodo',
      janelasEntrada: [{ inicio: 0, fim: 0 }],
      precoCentavos: 15000,
      termino: { tipo: 'duracao', minutos: 180 },
      excedente: { tipo: 'percentual', percentual: 25 },
      fracaoMin: 60,
      toleranciaMin: 0,
      baseAutomatica: true,
    },
  ],
}
const estadia = {
  categoriaId: 'lux',
  linhaId: 'lux-3h' as string | null,
  entradaEm: '2026-12-10T17:00:00.000Z',
  contaSolicitadaEm: null as string | null,
  pessoas: 2,
}
const agora = new Date('2026-12-10T18:00:00.000Z')
const consumo = (totalCentavos: number, estornadoEm: string | null = null) => ({ totalCentavos, estornadoEm })

describe('calcularPrevia', () => {
  it('Luxo aberto ha 1 h: hospedagem 15000, total 15000', () => {
    const r = calcularPrevia({ conteudo, motel, estadia, agora, consumos: [], ajustes: [] })
    expect(r).toMatchObject({ totais: { totalHospedagemCentavos: 15000, totalCentavos: 15000 } })
  })

  it('soma consumos nao estornados e ajustes; ignora o estornado', () => {
    const r = calcularPrevia({
      conteudo,
      motel,
      estadia,
      agora,
      consumos: [consumo(1200), consumo(800, '2026-12-10T17:30:00.000Z')],
      ajustes: [
        { tipo: 'desconto', valorCentavos: 500 },
        { tipo: 'acrescimo', valorCentavos: 200 },
      ],
    })
    expect(r).toMatchObject({ totais: { totalConsumoCentavos: 1200, totalAjustesCentavos: -300, totalCentavos: 15900 } })
  })

  it("'agora' atrasado em relacao a entrada (tick de 15 s) nao quebra: conta como recem-aberta", () => {
    const r = calcularPrevia({ conteudo, motel, estadia, agora: new Date('2026-12-10T16:59:50.000Z'), consumos: [], ajustes: [] })
    expect(r).toMatchObject({ totais: { totalHospedagemCentavos: 15000 }, calculo: { minutosDecorridos: 0 } })
  })

  it('erro do motor vira { erro } com texto, sem lancar', () => {
    const r = calcularPrevia({ conteudo, motel, estadia: { ...estadia, linhaId: 'nao-existe' }, agora, consumos: [], ajustes: [] })
    expect(r).toHaveProperty('erro')
    expect(typeof (r as { erro: string }).erro).toBe('string')
  })
})
