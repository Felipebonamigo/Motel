import { describe, expect, test } from 'vitest'
import { tabelasAfetadas } from '../../src/dados/tempo-real.js'

describe('tabelasAfetadas', () => {
  test('estadias invalida tambem suites', () => {
    expect(tabelasAfetadas({ payload: { tabela: 'estadias' } })).toEqual(['estadias', 'suites'])
  })

  test('outra tabela invalida so ela', () => {
    expect(tabelasAfetadas({ payload: { tabela: 'consumos' } })).toEqual(['consumos'])
  })

  test.each([
    ['null', null],
    ['undefined', undefined],
    ['texto', 'estadias'],
    ['sem payload', {}],
    ['payload nulo', { payload: null }],
    ['tabela nao e texto', { payload: { tabela: 7 } }],
    ['tabela vazia', { payload: { tabela: '' } }],
  ])('mensagem malformada (%s) -> []', (_nome, mensagem) => {
    expect(tabelasAfetadas(mensagem)).toEqual([])
  })
})
