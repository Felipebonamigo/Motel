import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { montarTabela, type ConteudoTabela } from '@gestor/contratos'
import { describe, expect, it } from 'vitest'
import { linhaAutomatica, linhasDisponiveis } from '../../src/telas/mapa/linhas-disponiveis.js'

const { tabelaBase } = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../../../docs/especificacao/vetores-tarifa.json', import.meta.url)), 'utf8'),
) as { tabelaBase: ConteudoTabela & { fuso: string; congelamentoMin: number } }
const tabela = montarTabela(tabelaBase, { fuso: 'America/Sao_Paulo', congelamentoMin: 15 })

const TERCA_14H = '2026-12-01T17:00:00.000Z'
const TERCA_22H30 = '2026-12-02T01:30:00.000Z'
const SABADO_14H = '2026-12-05T17:00:00.000Z'
const ids = (categoria: string, quando: string) => linhasDisponiveis(tabela, categoria, quando).map((x) => x.linha.id)

describe('linhasDisponiveis', () => {
  it('standard na terca 14h: 2h e 12h da semana, sem pernoite nem fim de semana', () => {
    expect(ids('std', TERCA_14H).sort()).toEqual(['std-12h-semana', 'std-2h-semana'])
  })

  it('standard na terca 22h30: inclui o pernoite', () => {
    expect(ids('std', TERCA_22H30)).toContain('std-pernoite')
  })

  it('standard no sabado 14h: 2h do fim de semana, nao a da semana', () => {
    const r = ids('std', SABADO_14H)
    expect(r).toContain('std-2h-fds')
    expect(r).not.toContain('std-2h-semana')
  })

  it.each([TERCA_14H, TERCA_22H30, SABADO_14H])('luxo em %s: as tres linhas do luxo', (quando) => {
    const r = ids('lux', quando)
    expect(r).toHaveLength(3)
    expect(r).toContain('lux-3h')
  })

  it('traz o fim previsto de cada linha', () => {
    const l = linhasDisponiveis(tabela, 'lux', TERCA_14H).find((x) => x.linha.id === 'lux-3h')!
    expect(l.fimPrevisto).toBe('2026-12-01T20:00:00.000Z')
  })
})

describe('linhaAutomatica', () => {
  it('escolhe a base automatica pela janela de entrada', () => {
    expect(linhaAutomatica(tabela, 'std', TERCA_14H)).toMatchObject({ linha: { id: 'std-2h-semana' } })
    expect(linhaAutomatica(tabela, 'std', SABADO_14H)).toMatchObject({ linha: { id: 'std-2h-fds' } })
  })

  it('categoria sem tarifa devolve o codigo do erro', () => {
    expect(linhaAutomatica(tabela, 'sem', TERCA_14H)).toEqual({ erro: 'SEM_TARIFA' })
  })
})
