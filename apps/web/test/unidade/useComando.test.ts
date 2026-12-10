import { describe, expect, test, vi } from 'vitest'
import { ErroComando, criarEnviarComando, type Aprovacao } from '../../src/comandos/enviar.js'
import { mensagemDeErro } from '../../src/comandos/mensagens.js'
import { criarControleComando, type DependenciasControle } from '../../src/comandos/controle.js'

const APROVACAO: Aprovacao = { aprovadorId: 'g1', pin: '1234' }

function deps(sobrescrever: Partial<DependenciasControle<unknown>>): DependenciasControle<unknown> {
  return {
    enviar: async () => ({}),
    aprovacao: { pedir: async () => APROVACAO, fechar: () => {} },
    conexao: () => 'conectado',
    aoSucesso: () => {},
    ...sobrescrever,
  }
}

describe('criarControleComando', () => {
  test('(b) duas chamadas seguidas enquanto envia: 1 chamada real; a segunda devolve undefined', async () => {
    let liberar!: (v: unknown) => void
    const enviar = vi.fn(() => new Promise((r) => (liberar = r)))
    const c = criarControleComando('motel.configurar', deps({ enviar }))
    const primeira = c.enviar({ nome: 'A' })
    expect(c.estado().enviando).toBe(true)
    expect(await c.enviar({ nome: 'B' })).toBeUndefined()
    liberar({ ok: 1 })
    expect(await primeira).toEqual({ ok: 1 })
    expect(enviar).toHaveBeenCalledTimes(1)
    expect(c.estado()).toMatchObject({ enviando: false, erro: null })
  })

  test('(c) APROVACAO_NECESSARIA: pede o dialogo uma vez e reenvia com aprovacao e id novo', async () => {
    const corpos: Array<Record<string, unknown>> = []
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      const corpo = JSON.parse(init.body as string) as Record<string, unknown>
      corpos.push(corpo)
      return corpo.aprovacao
        ? new Response(JSON.stringify({ ok: true, resultado: { feito: true } }), { status: 200 })
        : new Response(JSON.stringify({ ok: false, erro: { codigo: 'APROVACAO_NECESSARIA' } }), { status: 403 })
    })
    const enviarComando = criarEnviarComando({
      fetch,
      obterToken: async () => 't',
      obterMotelId: () => 'm',
      obterDispositivoId: () => 'd',
    })
    const pedir = vi.fn(async () => APROVACAO)
    const aoSucesso = vi.fn()
    const c = criarControleComando(
      'caixa.movimentar',
      deps({ enviar: enviarComando, aprovacao: { pedir, fechar: () => {} }, aoSucesso }),
    )
    expect(await c.enviar({ x: 1 })).toEqual({ feito: true })
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(corpos).toHaveLength(2)
    expect(corpos[0]!.aprovacao).toBeUndefined()
    expect(corpos[1]!.aprovacao).toEqual(APROVACAO)
    expect(corpos[1]!.id).not.toBe(corpos[0]!.id)
    expect(aoSucesso).toHaveBeenCalledTimes(1)
  })

  test('PIN_INVALIDO mantem o dialogo: pede de novo com a mensagem e fecha no fim', async () => {
    const enviar = vi
      .fn()
      .mockRejectedValueOnce(new ErroComando('APROVACAO_NECESSARIA'))
      .mockRejectedValueOnce(new ErroComando('PIN_INVALIDO'))
      .mockResolvedValueOnce({ ok: 1 })
    const pedir = vi.fn(async (_erro: string | null) => APROVACAO)
    const fechar = vi.fn()
    const c = criarControleComando('caixa.movimentar', deps({ enviar, aprovacao: { pedir, fechar } }))
    expect(await c.enviar({})).toEqual({ ok: 1 })
    expect(pedir).toHaveBeenCalledTimes(2)
    expect(pedir.mock.calls[0]![0]).toBeNull()
    expect(pedir.mock.calls[1]![0]).toBe(mensagemDeErro('PIN_INVALIDO'))
    expect(fechar).toHaveBeenCalled()
  })

  test('cancelar o dialogo deixa o erro APROVACAO_NECESSARIA e devolve undefined', async () => {
    const enviar = vi.fn().mockRejectedValue(new ErroComando('APROVACAO_NECESSARIA'))
    const c = criarControleComando(
      'caixa.movimentar',
      deps({ enviar, aprovacao: { pedir: async () => null, fechar: () => {} } }),
    )
    expect(await c.enviar({})).toBeUndefined()
    expect(c.estado().erro?.codigo).toBe('APROVACAO_NECESSARIA')
    expect(enviar).toHaveBeenCalledTimes(1)
  })

  test('sem conexao: nao envia e define SEM_CONEXAO', async () => {
    const enviar = vi.fn()
    const c = criarControleComando('motel.configurar', deps({ enviar, conexao: () => 'sem_conexao' }))
    expect(await c.enviar({})).toBeUndefined()
    expect(enviar).not.toHaveBeenCalled()
    expect(c.estado().erro?.codigo).toBe('SEM_CONEXAO')
  })

  test('erro comum fica em estado; limpar zera; novo envio zera o erro', async () => {
    const enviar = vi.fn().mockRejectedValueOnce(new ErroComando('SUITE_OCUPADA')).mockResolvedValueOnce({})
    const c = criarControleComando('motel.configurar', deps({ enviar }))
    expect(await c.enviar({})).toBeUndefined()
    expect(c.estado().erro?.codigo).toBe('SUITE_OCUPADA')
    c.limpar()
    expect(c.estado().erro).toBeNull()
    await c.enviar({})
    expect(c.estado().erro).toBeNull()
  })

  test('assinantes sao avisados a cada mudanca', async () => {
    const c = criarControleComando('motel.configurar', deps({}))
    const ouvinte = vi.fn()
    c.assinar(ouvinte)
    await c.enviar({})
    expect(ouvinte).toHaveBeenCalled()
  })
})
