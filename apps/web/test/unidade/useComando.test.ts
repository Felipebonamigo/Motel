import { describe, expect, test, vi } from 'vitest'
import { criarPontoDeAprovacao, type PedidoAprovacao } from '../../src/comandos/ponto-aprovacao.js'
import { criarControleComando, type DependenciasControle, type PontoDeAprovacao } from '../../src/comandos/controle.js'
import { ErroComando, criarEnviarComando, type Aprovacao } from '../../src/comandos/enviar.js'
import { mensagemDeErro } from '../../src/comandos/mensagens.js'

const APROVACAO: Aprovacao = { aprovadorId: 'g1', pin: '1234' }

/** Ponto de aprovacao de teste: `pedir` responde na hora com o que o roteiro mandar. */
function pontoFalso(responder: (erro: string | null) => Promise<Aprovacao | null> | Aprovacao | null) {
  const fechar = vi.fn()
  const pedir = vi.fn((erro: string | null) => ({ resposta: Promise.resolve(responder(erro)), fechar }))
  return { ponto: { pedir } satisfies PontoDeAprovacao, pedir, fechar }
}

function deps(sobrescrever: Partial<DependenciasControle<unknown>>): DependenciasControle<unknown> {
  return {
    enviar: async () => ({}),
    aprovacao: pontoFalso(() => APROVACAO).ponto,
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
    const { ponto, pedir } = pontoFalso(() => APROVACAO)
    const aoSucesso = vi.fn()
    const c = criarControleComando('caixa.movimentar', deps({ enviar: enviarComando, aprovacao: ponto, aoSucesso }))
    expect(await c.enviar({ x: 1 })).toEqual({ feito: true })
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(corpos).toHaveLength(2)
    expect(corpos[0]!.aprovacao).toBeUndefined()
    expect(corpos[1]!.aprovacao).toEqual(APROVACAO)
    expect(corpos[1]!.id).not.toBe(corpos[0]!.id)
    expect(aoSucesso).toHaveBeenCalledTimes(1)
  })

  test.each(['PIN_INVALIDO', 'PIN_BLOQUEADO'])('%s mantem o dialogo: pede de novo com a mensagem e fecha no fim', async (codigo) => {
    const enviar = vi
      .fn()
      .mockRejectedValueOnce(new ErroComando('APROVACAO_NECESSARIA'))
      .mockRejectedValueOnce(new ErroComando(codigo))
      .mockResolvedValueOnce({ ok: 1 })
    const { ponto, pedir, fechar } = pontoFalso(() => APROVACAO)
    const c = criarControleComando('caixa.movimentar', deps({ enviar, aprovacao: ponto }))
    expect(await c.enviar({})).toEqual({ ok: 1 })
    expect(pedir).toHaveBeenCalledTimes(2)
    expect(pedir.mock.calls[0]![0]).toBeNull()
    expect(pedir.mock.calls[1]![0]).toBe(mensagemDeErro(codigo))
    expect(fechar).toHaveBeenCalled()
  })

  test('cancelar o dialogo deixa o erro APROVACAO_NECESSARIA e devolve undefined', async () => {
    const enviar = vi.fn().mockRejectedValue(new ErroComando('APROVACAO_NECESSARIA'))
    const c = criarControleComando('caixa.movimentar', deps({ enviar, aprovacao: pontoFalso(() => null).ponto }))
    expect(await c.enviar({})).toBeUndefined()
    expect(c.estado().erro?.codigo).toBe('APROVACAO_NECESSARIA')
    expect(enviar).toHaveBeenCalledTimes(1)
  })

  test('cancelar na segunda rodada (depois de PIN errado) para, e a trava e liberada', async () => {
    const enviar = vi
      .fn()
      .mockRejectedValueOnce(new ErroComando('APROVACAO_NECESSARIA'))
      .mockRejectedValueOnce(new ErroComando('PIN_INVALIDO'))
      .mockResolvedValueOnce({ ok: 2 })
    let rodada = 0
    const { ponto } = pontoFalso(() => (++rodada === 1 ? APROVACAO : null))
    const c = criarControleComando('caixa.movimentar', deps({ enviar, aprovacao: ponto }))
    expect(await c.enviar({})).toBeUndefined()
    expect(enviar).toHaveBeenCalledTimes(2)
    expect(c.estado()).toMatchObject({ enviando: false })
    expect(c.estado().erro?.codigo).toBe('APROVACAO_NECESSARIA')
    expect(await c.enviar({})).toEqual({ ok: 2 })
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

  describe('retentativa apos FALHA_DE_REDE', () => {
    test('FALHA_DE_REDE avisa para reler (o servidor pode ter gravado); outro erro nao', async () => {
      const aoIncerto = vi.fn()
      const enviar = vi
        .fn()
        .mockRejectedValueOnce(new ErroComando('FALHA_DE_REDE'))
        .mockRejectedValueOnce(new ErroComando('ESTADO_INVALIDO'))
      const c = criarControleComando('motel.configurar', deps({ enviar, aoIncerto }))
      await c.enviar({ nome: 'A' })
      expect(aoIncerto).toHaveBeenCalledTimes(1)
      await c.enviar({ nome: 'B' })
      expect(aoIncerto).toHaveBeenCalledTimes(1)
    })

    const ids = (enviar: ReturnType<typeof vi.fn>) => enviar.mock.calls.map((c) => c[3] as string)

    test('mesmos dados reutilizam o id do envelope; dados diferentes ou outro resultado, id novo', async () => {
      const enviar = vi
        .fn()
        .mockRejectedValueOnce(new ErroComando('FALHA_DE_REDE'))
        .mockRejectedValueOnce(new ErroComando('FALHA_DE_REDE'))
        .mockRejectedValueOnce(new ErroComando('SUITE_OCUPADA'))
        .mockResolvedValue({})
      const c = criarControleComando('motel.configurar', deps({ enviar }))
      await c.enviar({ a: 1 })
      await c.enviar({ a: 1 }) // mesmos dados: mesmo id
      await c.enviar({ a: 2 }) // dados diferentes: id novo (e termina em erro de negocio)
      await c.enviar({ a: 2 }) // o erro de negocio descartou o id guardado
      const [a, b, d, e] = ids(enviar)
      expect(a).toBeTruthy()
      expect(b).toBe(a)
      expect(d).not.toBe(a)
      expect(e).not.toBe(d)
    })

    test('o id guardado some depois de um sucesso', async () => {
      const enviar = vi
        .fn()
        .mockRejectedValueOnce(new ErroComando('FALHA_DE_REDE'))
        .mockResolvedValue({})
      const c = criarControleComando('motel.configurar', deps({ enviar }))
      await c.enviar({ a: 1 })
      await c.enviar({ a: 1 })
      await c.enviar({ a: 1 })
      const [a, b, d] = ids(enviar)
      expect(b).toBe(a)
      expect(d).not.toBe(a)
    })
  })

  test('isolamento: o fim de um comando nao fecha nem prende o dialogo de outro (ponto compartilhado)', async () => {
    const aberturas: Array<unknown> = []
    const ponto = criarPontoDeAprovacao((p) => aberturas.push(p))
    // B abre o dialogo; A termina logo depois sem nunca ter pedido aprovacao.
    const enviarB = vi.fn().mockRejectedValueOnce(new ErroComando('APROVACAO_NECESSARIA')).mockResolvedValueOnce({ b: 1 })
    const B = criarControleComando('caixa.movimentar', deps({ enviar: enviarB, aprovacao: ponto }))
    const A = criarControleComando('motel.configurar', deps({ aprovacao: ponto }))
    const emB = B.enviar({})
    await vi.waitFor(() => expect(aberturas.at(-1)).not.toBeNull())
    await A.enviar({}) // o finally de A nao pode fechar o dialogo de B
    expect(aberturas.at(-1)).not.toBeNull()
    expect(B.estado().enviando).toBe(true)
    ponto.responder(APROVACAO)
    expect(await emB).toEqual({ b: 1 })
    expect(aberturas.at(-1)).toBeNull()
  })

  test('posse: A e B pedem no mesmo ponto; o fechar de A nao fecha o dialogo de B', async () => {
    const aberturas: Array<PedidoAprovacao | null> = []
    const ponto = criarPontoDeAprovacao((p) => aberturas.push(p))
    const A = criarControleComando(
      'caixa.movimentar',
      deps({ enviar: vi.fn().mockRejectedValue(new ErroComando('APROVACAO_NECESSARIA')), aprovacao: ponto }),
    )
    const enviarB = vi.fn().mockRejectedValueOnce(new ErroComando('APROVACAO_NECESSARIA')).mockResolvedValueOnce({ b: 1 })
    const B = criarControleComando('caixa.movimentar', deps({ enviar: enviarB, aprovacao: ponto }))

    const emA = A.enviar({})
    await vi.waitFor(() => expect(aberturas.length).toBe(1))
    const emB = B.enviar({})
    await vi.waitFor(() => expect(aberturas.length).toBe(2))
    const rodadaB = aberturas.at(-1)!.rodada

    // A perdeu o dialogo (resposta null), termina e roda o finally com o fechar dela.
    expect(await emA).toBeUndefined()
    expect(A.estado()).toMatchObject({ enviando: false })
    expect(aberturas.at(-1)).not.toBeNull()
    expect(aberturas.at(-1)!.rodada).toBe(rodadaB)

    // B segue normalmente ate responder.
    expect(B.estado().enviando).toBe(true)
    ponto.responder(APROVACAO)
    expect(await emB).toEqual({ b: 1 })
    expect(aberturas.at(-1)).toBeNull()
  })

  test('posse: B cancela depois de A ter terminado; B recebe null e libera a trava', async () => {
    const ponto = criarPontoDeAprovacao(() => {})
    const rejeita = () => vi.fn().mockRejectedValue(new ErroComando('APROVACAO_NECESSARIA'))
    const A = criarControleComando('caixa.movimentar', deps({ enviar: rejeita(), aprovacao: ponto }))
    const B = criarControleComando('caixa.movimentar', deps({ enviar: rejeita(), aprovacao: ponto }))
    const emA = A.enviar({})
    await Promise.resolve()
    const emB = B.enviar({})
    await emA
    ponto.responder(null)
    expect(await emB).toBeUndefined()
    expect(B.estado()).toMatchObject({ enviando: false })
    expect(B.estado().erro?.codigo).toBe('APROVACAO_NECESSARIA')
  })

  test('rede -> APROVACAO_NECESSARIA -> aprovado: o id volta a ser o mesmo na retentativa e muda com a aprovacao', async () => {
    const enviar = vi
      .fn()
      .mockRejectedValueOnce(new ErroComando('FALHA_DE_REDE'))
      .mockRejectedValueOnce(new ErroComando('APROVACAO_NECESSARIA'))
      .mockResolvedValueOnce({ ok: 1 })
    const c = criarControleComando('caixa.movimentar', deps({ enviar, aprovacao: pontoFalso(() => APROVACAO).ponto }))
    await c.enviar({ v: 1 }) // falha de rede
    expect(await c.enviar({ v: 1 })).toEqual({ ok: 1 }) // retentativa -> pede aprovacao -> aprovado
    const [primeira, retentativa, aprovada] = enviar.mock.calls.map((x) => x[3] as string)
    expect(retentativa).toBe(primeira)
    expect(aprovada).not.toBe(retentativa)
    expect(enviar.mock.calls[2]![2]).toEqual(APROVACAO)
  })

  test('aprovadorInicial: mantido depois de PIN errado, zerado quando o dialogo fecha', () => {
    const aberturas: Array<PedidoAprovacao | null> = []
    const ponto = criarPontoDeAprovacao((p) => aberturas.push(p))
    ponto.pedir(null)
    expect(aberturas.at(-1)!.aprovadorInicial).toBeNull()
    ponto.responder({ aprovadorId: 'g2', pin: '1234' })
    const segunda = ponto.pedir('PIN incorreto.')
    expect(aberturas.at(-1)!.aprovadorInicial).toBe('g2')
    segunda.fechar()
    ponto.pedir(null)
    expect(aberturas.at(-1)!.aprovadorInicial).toBeNull()
  })

  test('fechar do dono resolve a pendente com null (nada fica preso)', async () => {
    const ponto = criarPontoDeAprovacao(() => {})
    const s = ponto.pedir(null)
    s.fechar()
    expect(await s.resposta).toBeNull()
  })
})
