import { expect, test } from 'vitest'
import { calcularConta, ErroTarifa, type LinhaTarifa, type TabelaPrecos } from '../src/index.js'

function linha(id: string, paraLinhaId?: string): LinhaTarifa {
  return {
    id,
    categoriaId: 'c',
    modalidade: 'periodo',
    janelasEntrada: [{ inicio: 0, fim: 0 }],
    precoCentavos: 1000,
    termino: { tipo: 'duracao', minutos: 60 },
    excedente: { tipo: 'fixo', valorCentavos: 100 },
    fracaoMin: 15,
    toleranciaMin: 0,
    ...(paraLinhaId ? { conversao: { aposMin: 1, paraLinhaId, teto: false } } : {}),
    baseAutomatica: id === 'a',
  }
}

function tabela(linhas: LinhaTarifa[]): TabelaPrecos {
  return {
    fuso: 'America/Sao_Paulo',
    congelamentoMin: 0,
    datasEspeciais: [],
    categorias: [{ id: 'c', nome: 'C', pessoasIncluidas: 2, pessoaExtra: { tipo: 'fixo', valorCentavos: 0 } }],
    linhas,
  }
}

const base = { categoriaId: 'c', entrada: '2026-12-09T17:00:00.000Z', agora: '2026-12-09T17:10:00.000Z', pessoas: 2 }

test('conversao em ciclo lanca CONVERSAO_CICLICA em vez de entrar em laco', () => {
  const t = tabela([linha('a', 'b'), linha('b', 'c'), linha('c', 'd'), linha('d', 'a')])
  let lancado: unknown
  try {
    calcularConta({ ...base, tabela: t })
  } catch (e) {
    lancado = e
  }
  expect(lancado).toBeInstanceOf(ErroTarifa)
  expect((lancado as ErroTarifa).codigo).toBe('CONVERSAO_CICLICA')
})

test('cadeia a -> b -> c termina em c com regra conversao', () => {
  const r = calcularConta({ ...base, tabela: tabela([linha('a', 'b'), linha('b', 'c'), linha('c')]) })
  expect(r.linhaInicialId).toBe('a')
  expect(r.linhaFinalId).toBe('c')
  expect(r.regra).toBe('conversao')
})
