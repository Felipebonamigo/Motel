import type { ConteudoTabela } from '@gestor/contratos'
import { describe, expect, it } from 'vitest'
import { avisosDoConteudo, lerInteiro } from '../../src/telas/tarifas/validacao.js'

const valido = (): ConteudoTabela => ({
  datasEspeciais: [{ nome: 'Feriado', inicio: '2026-12-08T03:00:00.000Z', fim: '2026-12-09T03:00:00.000Z', tratarComoDiaSemana: 6 }],
  categorias: [{ id: 'c1', nome: 'Luxo', pessoasIncluidas: 2, pessoaExtra: { tipo: 'fixo', valorCentavos: 3000 } }],
  linhas: [
    {
      id: 'l1',
      categoriaId: 'c1',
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
})

describe('avisosDoConteudo', () => {
  it('conteúdo válido não tem aviso', () => expect(avisosDoConteudo(valido())).toEqual([]))

  it('aponta categoria, linha e data pelo nome, em português', () => {
    const c = valido()
    c.categorias[0]!.pessoasIncluidas = Number.NaN
    c.linhas[0]!.precoCentavos = 1.5
    c.linhas[0]!.fracaoMin = 1.5
    c.datasEspeciais[0]!.nome = ''
    expect(avisosDoConteudo(c)).toEqual([
      'Categoria Luxo: pessoas incluídas inválido.',
      'Linha Luxo 3h: preço inválido.',
      'Linha Luxo 3h: fração inválido.',
      'Data especial 1: nome inválido.',
    ])
  })

  it('nunca devolve texto cru do Zod', () => {
    const c = valido()
    c.linhas[0]!.fracaoMin = Number.NaN
    expect(avisosDoConteudo(c).join(' ')).not.toMatch(/expected|Invalid|received/i)
  })
})

describe('avisosDoConteudo: formas estranhas', () => {
  it('conteúdo que nem é objeto (path vazio)', () => {
    expect(avisosDoConteudo(null as unknown as ConteudoTabela)).toEqual(['Tabela: há itens demais ou o conteúdo está incompleto.'])
  })
  it('chave extra na linha', () => {
    const c = valido()
    ;(c.linhas[0] as Record<string, unknown>).nome = 'x'
    expect(avisosDoConteudo(c)).toEqual(['Linha Luxo 3h: formato inválido.'])
  })
  it('itens demais', () => {
    const c = valido()
    c.datasEspeciais = Array.from({ length: 101 }, () => c.datasEspeciais[0]!)
    expect(avisosDoConteudo(c)).toEqual(['Tabela: há itens demais ou o conteúdo está incompleto.'])
  })
  it('linha malformada não derruba os avisos', () => {
    const c = valido()
    c.linhas = [null as never]
    expect(avisosDoConteudo(c).length).toBeGreaterThan(0)
  })
})

describe('lerInteiro', () => {
  it.each([
    ['3', 99, 3],
    ['0', 99, 0],
    ['', 99, null],
    ['a', 99, null],
    ['-1', 99, null],
    ['1.5', 99, null],
    ['100', 99, null],
  ])('%j (max %i) -> %j', (texto, max, esperado) => expect(lerInteiro(texto, max)).toBe(esperado))
})
