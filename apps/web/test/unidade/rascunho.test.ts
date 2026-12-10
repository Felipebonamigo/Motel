import type { ConteudoTabela } from '@gestor/contratos'
import { describe, expect, it } from 'vitest'
import { incluirLinha, novoIdDeLinha, novoRascunhoDe, removerLinha, trocarLinha } from '../../src/telas/tarifas/rascunho.js'

const linha = (id: string, extra: Partial<ConteudoTabela['linhas'][number]> = {}): ConteudoTabela['linhas'][number] => ({
  id,
  categoriaId: 'c1',
  modalidade: 'periodo',
  janelasEntrada: [{ inicio: 0, fim: 0 }],
  precoCentavos: 1000,
  termino: { tipo: 'duracao', minutos: 120 },
  excedente: { tipo: 'fixo', valorCentavos: 500 },
  fracaoMin: 60,
  toleranciaMin: 0,
  baseAutomatica: false,
  ...extra,
})

const base = (): ConteudoTabela => ({
  datasEspeciais: [],
  categorias: [{ id: 'c1', nome: 'Luxo', pessoasIncluidas: 2, pessoaExtra: { tipo: 'fixo', valorCentavos: 3000 } }],
  linhas: [linha('luxo-3h'), linha('luxo-diaria', { conversao: { aposMin: 60, paraLinhaId: 'luxo-3h', teto: false } })],
})

describe('novoRascunhoDe', () => {
  it('copia profunda', () => {
    const origem = base()
    const copia = novoRascunhoDe(origem)
    expect(copia).toEqual(origem)
    copia.linhas[0]!.precoCentavos = 1
    copia.categorias[0]!.pessoaExtra = { tipo: 'percentual', percentual: 10 }
    expect(origem.linhas[0]!.precoCentavos).toBe(1000)
    expect(origem.categorias[0]!.pessoaExtra).toEqual({ tipo: 'fixo', valorCentavos: 3000 })
  })
})

describe('novoIdDeLinha', () => {
  it('slug sem acento e com hífen', () => expect(novoIdDeLinha(base(), 'Luxo Diária 2')).toBe('luxo-diaria-2'))
  it('único no documento', () => {
    expect(novoIdDeLinha(base(), 'Luxo 3h')).toBe('luxo-3h-2')
    const c = incluirLinha(base(), linha('luxo-3h-2'))
    expect(novoIdDeLinha(c, 'Luxo 3h')).toBe('luxo-3h-3')
  })
  it('nome vazio ainda dá id', () => expect(novoIdDeLinha(base(), '  ')).toBe('linha'))
})

describe('edição pura', () => {
  it('trocarLinha não muda o original', () => {
    const c = base()
    const novo = trocarLinha(c, 'luxo-3h', linha('luxo-3h', { precoCentavos: 6500 }))
    expect(novo.linhas[0]!.precoCentavos).toBe(6500)
    expect(c.linhas[0]!.precoCentavos).toBe(1000)
  })
  it('removerLinha tira a conversão que apontava para ela', () => {
    const novo = removerLinha(base(), 'luxo-3h')
    expect(novo.linhas.map((l) => l.id)).toEqual(['luxo-diaria'])
    expect(novo.linhas[0]!.conversao).toBeUndefined()
  })
})
