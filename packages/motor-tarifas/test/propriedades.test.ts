// Rede de seguranca do §5.2 (itens 1, 2, 3 e 5). Escrita depois do codigo: um contraexemplo e conferido a mao.
import fc from 'fast-check'
import { expect, test } from 'vitest'
import { calcularConta, type EntradaCalculo, type LinhaTarifa, type TabelaPrecos } from '../src/index.js'

const INICIO_2026 = Date.parse('2026-01-01T00:00:00.000Z')
const FIM_2026 = Date.parse('2027-01-01T00:00:00.000Z')

const arbLinha = (id: string, base: boolean): fc.Arbitrary<LinhaTarifa> =>
  fc.record({
    id: fc.constant(id),
    categoriaId: fc.constant('c'),
    modalidade: fc.constant('periodo' as const),
    janelasEntrada: fc.constant([{ inicio: 0, fim: 0 }]),
    precoCentavos: fc.integer({ min: 0, max: 100_000 }),
    termino: fc.record({ tipo: fc.constant('duracao' as const), minutos: fc.integer({ min: 1, max: 1440 }) }),
    excedente: fc.oneof(
      fc.record({ tipo: fc.constant('fixo' as const), valorCentavos: fc.integer({ min: 0, max: 20_000 }) }),
      fc.record({ tipo: fc.constant('percentual' as const), percentual: fc.integer({ min: 0, max: 100 }) }),
    ),
    fracaoMin: fc.integer({ min: 1, max: 120 }),
    toleranciaMin: fc.integer({ min: 0, max: 60 }),
    baseAutomatica: fc.constant(base),
  })

const arbTabela: fc.Arbitrary<TabelaPrecos> = fc
  .tuple(
    fc.integer({ min: 1, max: 3 }),
    arbLinha('l0', true),
    arbLinha('l1', false),
    arbLinha('l2', false),
    fc.integer({ min: 1, max: 4 }),
    fc.oneof(
      fc.record({ tipo: fc.constant('fixo' as const), valorCentavos: fc.integer({ min: 0, max: 20_000 }) }),
      fc.record({ tipo: fc.constant('percentual' as const), percentual: fc.integer({ min: 0, max: 100 }) }),
    ),
  )
  .map(([n, l0, l1, l2, pessoasIncluidas, pessoaExtra]) => ({
    fuso: 'America/Sao_Paulo',
    congelamentoMin: 15,
    datasEspeciais: [],
    categorias: [{ id: 'c', nome: 'C', pessoasIncluidas, pessoaExtra }],
    linhas: [l0, l1, l2].slice(0, n),
  }))

const arbEntrada: fc.Arbitrary<{ e: EntradaCalculo; maisMinutos: number }> = fc
  .tuple(
    arbTabela,
    fc.integer({ min: INICIO_2026, max: FIM_2026 - 1 }),
    fc.integer({ min: 0, max: 4320 }),
    fc.integer({ min: 0, max: 4320 }),
    fc.integer({ min: 0, max: 59_999 }),
    fc.integer({ min: 1, max: 6 }),
  )
  .map(([tabela, entradaMs, min, maisMinutos, ms, pessoas]) => ({
    e: {
      tabela,
      categoriaId: 'c',
      entrada: new Date(entradaMs).toISOString(),
      agora: new Date(entradaMs + min * 60_000 + ms).toISOString(),
      pessoas,
    },
    maisMinutos,
  }))

const opcoes = { numRuns: 200 }

test('total e inteiro seguro, >= 0 e igual a soma dos itens', () => {
  fc.assert(
    fc.property(arbEntrada, ({ e }) => {
      const r = calcularConta(e)
      expect(Number.isSafeInteger(r.totalCentavos)).toBe(true)
      expect(r.totalCentavos).toBeGreaterThanOrEqual(0)
      expect(r.totalCentavos).toBe(r.itens.reduce((s, i) => s + i.valorCentavos, 0))
    }),
    opcoes,
  )
})

test('monotonicidade no tempo (tabela sem conversao)', () => {
  fc.assert(
    fc.property(arbEntrada, ({ e, maisMinutos }) => {
      const depois = { ...e, agora: new Date(Date.parse(e.agora) + maisMinutos * 60_000).toISOString() }
      expect(calcularConta(depois).totalCentavos).toBeGreaterThanOrEqual(calcularConta(e).totalCentavos)
    }),
    opcoes,
  )
})

test('determinismo: mesma entrada, mesmo resultado', () => {
  fc.assert(
    fc.property(arbEntrada, ({ e }) => {
      expect(calcularConta(e)).toEqual(calcularConta(e))
    }),
    opcoes,
  )
})

test('minutosDecorridos = floor(fim/60000) - floor(entrada/60000)', () => {
  fc.assert(
    fc.property(arbEntrada, ({ e }) => {
      const esperado = Math.floor(Date.parse(e.agora) / 60_000) - Math.floor(Date.parse(e.entrada) / 60_000)
      expect(calcularConta(e).minutosDecorridos).toBe(esperado)
    }),
    opcoes,
  )
})
