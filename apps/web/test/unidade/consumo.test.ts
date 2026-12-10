import { describe, expect, it } from 'vitest'
import {
  agruparPorGrupo,
  definirQuantidade,
  filtrarProdutos,
  lancarEmSequencia,
  somarAoCarrinho,
  type ItemDoCarrinho,
} from '../../src/telas/mapa/consumo.js'

const produto = (nome: string, grupo = 'geral', ativo = true) => ({ id: `p-${nome}`, nome, grupo, ativo })
const agua = produto('Água 500', 'bebidas')
const cerveja = produto('Cerveja', 'bebidas')
const amendoim = produto('Amendoim', 'petiscos')
const velho = produto('Cerveja antiga', 'bebidas', false)

describe('filtrarProdutos', () => {
  const todos = [agua, cerveja, amendoim, velho]
  it('busca sem acento e sem diferenciar maiuscula: "agu" acha "Água 500"', () => {
    expect(filtrarProdutos(todos, 'agu')).toEqual([agua])
    expect(filtrarProdutos(todos, 'ÁGU')).toEqual([agua])
  })
  it('busca vazia devolve os ativos; produto inativo nunca aparece', () => {
    expect(filtrarProdutos(todos, '  ')).toEqual([agua, cerveja, amendoim])
    expect(filtrarProdutos(todos, 'cerv')).toEqual([cerveja])
  })
})

describe('agruparPorGrupo', () => {
  it('agrupa na ordem em que cada grupo aparece', () => {
    expect(agruparPorGrupo([agua, amendoim, cerveja])).toEqual([
      { grupo: 'bebidas', produtos: [agua, cerveja] },
      { grupo: 'petiscos', produtos: [amendoim] },
    ])
  })
})

describe('carrinho', () => {
  let n = 0
  const novoId = () => `id-${++n}`
  it('tocar duas vezes soma na mesma linha e guarda um id estavel', () => {
    let c: ItemDoCarrinho[] = []
    c = somarAoCarrinho(c, 'a', novoId)
    c = somarAoCarrinho(c, 'a', novoId)
    c = somarAoCarrinho(c, 'b', novoId)
    expect(c).toEqual([
      { id: 'id-1', produtoId: 'a', quantidade: 2 },
      { id: 'id-2', produtoId: 'b', quantidade: 1 },
    ])
  })
  it('quantidade limitada a 99; zero ou menos remove a linha', () => {
    const c: ItemDoCarrinho[] = [{ id: 'x', produtoId: 'a', quantidade: 2 }]
    expect(definirQuantidade(c, 'x', 500)).toEqual([{ id: 'x', produtoId: 'a', quantidade: 99 }])
    expect(definirQuantidade(c, 'x', 0)).toEqual([])
    expect(somarAoCarrinho([{ id: 'x', produtoId: 'a', quantidade: 99 }], 'a', () => 'y')[0]!.quantidade).toBe(99)
  })
})

describe('lancarEmSequencia', () => {
  const itens: ItemDoCarrinho[] = [
    { id: '1', produtoId: 'a', quantidade: 2 },
    { id: '2', produtoId: 'b', quantidade: 1 },
    { id: '3', produtoId: 'c', quantidade: 1 },
  ]
  it('envia um por vez, na ordem', async () => {
    const ordem: string[] = []
    const r = await lancarEmSequencia(itens, async (i) => {
      ordem.push(i.id)
      return true
    })
    expect(ordem).toEqual(['1', '2', '3'])
    expect(r).toEqual({ entraram: itens, falhou: null, faltam: [] })
  })
  it('para no primeiro erro e diz quais entraram e quais faltam', async () => {
    const chamados: string[] = []
    const r = await lancarEmSequencia(itens, async (i) => {
      chamados.push(i.id)
      return i.id !== '2'
    })
    expect(chamados).toEqual(['1', '2'])
    expect(r.entraram).toEqual([itens[0]])
    expect(r.falhou).toEqual(itens[1])
    expect(r.faltam).toEqual([itens[1], itens[2]])
  })
})
