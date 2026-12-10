import type { ConteudoTabela } from '@gestor/contratos'
import { describe, expect, it } from 'vitest'
import { problemasDaTabela, textoDoProblema } from '../../src/telas/tarifas/texto-problemas.js'

type L = ConteudoTabela['linhas'][number]
const motel = { fuso: 'America/Sao_Paulo', congelamentoMin: 10 }
const semana = [{ inicio: 1080, fim: 8280 }]
const l = (id: string, resto: Partial<L>): L => ({
  id,
  categoriaId: 'std',
  modalidade: 'periodo',
  janelasEntrada: [{ inicio: 0, fim: 0 }],
  precoCentavos: 6000,
  termino: { tipo: 'duracao', minutos: 120 },
  excedente: { tipo: 'fixo', valorCentavos: 2000 },
  fracaoMin: 60,
  toleranciaMin: 0,
  baseAutomatica: false,
  ...resto,
})
const base = (linhas: L[]): ConteudoTabela => ({
  datasEspeciais: [],
  categorias: [
    {
      id: 'std',
      nome: 'Standard',
      pessoasIncluidas: 2,
      pessoaExtra: { tipo: 'fixo', valorCentavos: 0 },
    },
  ],
  linhas,
})

describe('problemasDaTabela', () => {
  it('tabela sem problemas devolve lista vazia', () => {
    expect(problemasDaTabela(base([l('a', { baseAutomatica: true })]), motel)).toEqual([])
  })

  it('duas automáticas no mesmo horário: erro que nomeia a linha pelo rótulo', () => {
    const c = base([
      l('a', { baseAutomatica: true, janelasEntrada: semana }),
      l('b', {
        baseAutomatica: true,
        janelasEntrada: semana,
        termino: { tipo: 'duracao', minutos: 720 },
      }),
    ])
    const erro = problemasDaTabela(c, motel).find((p) => p.codigo === 'BASE_SOBREPOSTA')
    expect(erro?.severidade).toBe('erro')
    expect(erro?.texto).toContain('Standard 12h')
    expect(erro?.texto).toContain('modo automático')
  })

  it('aviso de buraco não é erro e nomeia a categoria', () => {
    const c = base([l('a', { baseAutomatica: true, janelasEntrada: semana })])
    const p = problemasDaTabela(c, motel)
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({ codigo: 'BASE_COM_BURACO', severidade: 'aviso' })
    expect(p[0]!.texto).toContain('Standard')
  })

  it('erros vêm antes dos avisos', () => {
    const c = base([
      l('a', { baseAutomatica: true, janelasEntrada: semana }),
      l('b', { baseAutomatica: true, janelasEntrada: semana }),
    ])
    const sev = problemasDaTabela(c, motel).map((p) => p.severidade)
    expect(sev).toEqual([...sev].sort((x, y) => (x === y ? 0 : x === 'erro' ? -1 : 1)))
    expect(sev[0]).toBe('erro')
  })

  it('conteúdo fora do esquema não explode', () => {
    expect(problemasDaTabela({ ...base([]), linhas: [null as never] }, motel)).toEqual([])
  })
})

describe('textoDoProblema', () => {
  const c = base([l('a', {})])
  it('código desconhecido tem texto genérico com o código', () => {
    const t = textoDoProblema(
      { codigo: 'CODIGO_NOVO' as never, severidade: 'erro', caminho: 'x', mensagem: 'm' },
      c,
    )
    expect(t).toContain('CODIGO_NOVO')
  })
  it('linha sem faixa de entrada', () => {
    const t = textoDoProblema(
      {
        codigo: 'SEM_JANELA',
        severidade: 'erro',
        caminho: 'linhas[0].janelasEntrada',
        mensagem: 'm',
      },
      c,
    )
    expect(t).toBe('Standard 2h: não tem nenhuma faixa de horário de entrada.')
  })
})
