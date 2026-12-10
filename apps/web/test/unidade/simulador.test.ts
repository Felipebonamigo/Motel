import type { ConteudoTabela } from '@gestor/contratos'
import { describe, expect, it } from 'vitest'
import { simular, type FormularioSimulador } from '../../src/telas/tarifas/conta-simulada.js'

const motel = { fuso: 'America/Sao_Paulo', congelamentoMin: 10 }
const conteudo: ConteudoTabela = {
  datasEspeciais: [],
  categorias: [
    {
      id: 'lux',
      nome: 'Luxo',
      pessoasIncluidas: 2,
      pessoaExtra: { tipo: 'fixo', valorCentavos: 3000 },
    },
  ],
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
const form = (p: Partial<FormularioSimulador> = {}): FormularioSimulador => ({
  categoriaId: 'lux',
  linhaId: null,
  entrada: '2026-12-10T14:00',
  saida: '2026-12-10T17:20',
  pessoas: '2',
  ...p,
})

describe('simular', () => {
  it('Luxo automático 14:00–17:20, 2 pessoas: base + 1 fração = R$ 187,50', () => {
    const r = simular(conteudo, motel, form())
    expect(r).toEqual({
      ok: true,
      itens: ['Luxo 3h R$ 150,00', 'Excedente 1 × R$ 37,50'],
      totalCentavos: 18750,
    })
  })

  it('3 pessoas: soma a pessoa extra fixa', () => {
    const r = simular(conteudo, motel, form({ pessoas: '3' }))
    expect(r).toMatchObject({ ok: true, totalCentavos: 21750 })
    expect(r.ok && r.itens).toContain('Pessoa extra R$ 30,00')
  })

  it('saída antes da entrada vira mensagem, não exceção', () => {
    expect(simular(conteudo, motel, form({ saida: '2026-12-10T13:00' }))).toEqual({
      ok: false,
      mensagem: 'Período inválido.',
    })
  })

  it('pessoas vazio ou data incompleta pedem preenchimento', () => {
    expect(simular(conteudo, motel, form({ pessoas: '' })).ok).toBe(false)
    expect(simular(conteudo, motel, form({ entrada: '' })).ok).toBe(false)
  })

  it('linha escolhida (contratado) é usada em vez do automático', () => {
    const r = simular(conteudo, motel, form({ linhaId: 'lux-3h', saida: '2026-12-10T16:00' }))
    expect(r).toMatchObject({ ok: true, totalCentavos: 15000 })
  })
})
