import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { validarTabela, type TabelaPrecos } from '../src/index.js'

const json = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../../docs/especificacao/vetores-tarifa.json', import.meta.url)), 'utf8'),
) as { tabelaBase: Omit<TabelaPrecos, 'fuso'> }

// Indices da base: linhas 0 std-2h-semana, 1 std-2h-fds, 2 std-12h-semana, 3 std-pernoite, 4 lux-3h,
// 5 lux-diaria, 6 lux-1h-promo; categorias 0 std, 1 lux, 2 sem.
function base(): TabelaPrecos {
  return { ...structuredClone(json.tabelaBase), fuso: 'America/Sao_Paulo' } as TabelaPrecos
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Mutavel = any

describe('validarTabela', () => {
  test('base dos vetores: so o aviso da categoria sem linha', () => {
    const problemas = validarTabela(base()).map(({ codigo, severidade, caminho }) => ({ codigo, severidade, caminho }))
    expect(problemas).toEqual([{ codigo: 'CATEGORIA_SEM_LINHA', severidade: 'aviso', caminho: 'categorias[2]' }])
  })

  test('toda mensagem e texto para o dono ler', () => {
    const t: Mutavel = base()
    t.linhas[0].precoCentavos = -1
    for (const p of validarTabela(t)) expect(p.mensagem.length).toBeGreaterThan(10)
  })

  test.each<[string, (t: Mutavel) => void, string, ('erro' | 'aviso')?, string?]>([
    ['preco negativo', (t) => (t.linhas[0].precoCentavos = -1), 'VALOR_INVALIDO', 'erro', 'linhas[0].precoCentavos'],
    ['preco com centavo quebrado', (t) => (t.linhas[0].precoCentavos = 10.5), 'VALOR_INVALIDO', 'erro'],
    ['percentual acima de 1000', (t) => (t.categorias[0].pessoaExtra.percentual = 1001), 'VALOR_INVALIDO', 'erro'],
    ['fracao zero', (t) => (t.linhas[0].fracaoMin = 0), 'MINUTOS_INVALIDOS', 'erro'],
    ['janela fora da semana', (t) => (t.linhas[0].janelasEntrada[0].fim = 10080), 'MINUTOS_INVALIDOS', 'erro'],
    ['linha sem janela', (t) => (t.linhas[0].janelasEntrada = []), 'SEM_JANELA', 'erro'],
    ['duas bases automaticas sobrepostas', (t) => (t.linhas[2].baseAutomatica = true), 'BASE_SOBREPOSTA', 'erro'],
    ['base automatica com buraco', (t) => (t.linhas[1].baseAutomatica = false), 'BASE_COM_BURACO', 'aviso'],
    ['conversao para linha inexistente', (t) => (t.linhas[0].conversao.paraLinhaId = 'nao-existe'), 'CONVERSAO_INVALIDA', 'erro'],
    ['conversao para si mesma', (t) => (t.linhas[0].conversao.paraLinhaId = 'std-2h-semana'), 'CONVERSAO_INVALIDA', 'erro'],
    ['conversao para outra categoria', (t) => (t.linhas[0].conversao.paraLinhaId = 'lux-3h'), 'CONVERSAO_INVALIDA', 'erro'],
    [
      'conversao em ciclo',
      (t) => (t.linhas[2].conversao = { aposMin: 900, paraLinhaId: 'std-2h-semana', teto: false }),
      'CONVERSAO_INVALIDA',
      'erro',
    ],
    ['conversao para linha mais barata', (t) => (t.linhas[2].precoCentavos = 5000), 'CONVERSAO_MAIS_BARATA', 'aviso'],
    [
      'datas especiais sobrepostas',
      (t) =>
        t.datasEspeciais.push({
          nome: 'x',
          inicio: '2026-12-08T12:00:00.000Z',
          fim: '2026-12-09T12:00:00.000Z',
          tratarComoDiaSemana: 0,
        }),
      'DATA_ESPECIAL_SOBREPOSTA',
      'erro',
    ],
    ['data especial vazia', (t) => (t.datasEspeciais[0].fim = t.datasEspeciais[0].inicio), 'DATA_ESPECIAL_SOBREPOSTA', 'erro'],
  ])('%s', (_nome, mutar, codigo, severidade, caminho) => {
    const t = base()
    mutar(t)
    const p = validarTabela(t).find((x) => x.codigo === codigo)
    expect(p, JSON.stringify(validarTabela(t))).toBeDefined()
    if (severidade) expect(p!.severidade).toBe(severidade)
    if (caminho) expect(p!.caminho).toBe(caminho)
  })

  test('entrada malformada vira problema, nunca excecao', () => {
    const t: Mutavel = base()
    t.linhas[0].janelasEntrada = null
    t.linhas[1].termino = undefined
    t.categorias[0].pessoaExtra = 'x'
    expect(() => validarTabela(t)).not.toThrow()
    expect(validarTabela(t).some((p) => p.severidade === 'erro')).toBe(true)
  })
})
