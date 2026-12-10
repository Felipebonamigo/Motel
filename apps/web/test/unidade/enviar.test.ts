import { describe, expect, test, vi } from 'vitest'
import { ErroComando, criarEnviarComando } from '../../src/comandos/enviar.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function montar(resposta: { status: number; corpo: unknown }) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(resposta.corpo), { status: resposta.status }))
  const enviar = criarEnviarComando({
    fetch,
    obterToken: async () => 'tok-123',
    obterMotelId: () => '11111111-1111-4111-8111-111111111111',
    obterDispositivoId: () => '22222222-2222-4222-8222-222222222222',
  })
  return { fetch, enviar }
}

describe('enviarComando', () => {
  test('envia token, id uuid, motelId e dispositivoId; devolve o resultado', async () => {
    const { fetch, enviar } = montar({ status: 200, corpo: { ok: true, resultado: { motelId: 'm' } } })
    expect(await enviar('motel.configurar', { nome: 'X' })).toEqual({ motelId: 'm' })
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/comandos')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok-123')
    const corpo = JSON.parse(init.body as string)
    expect(corpo.id).toMatch(UUID)
    expect(corpo).toMatchObject({
      tipo: 'motel.configurar',
      motelId: '11111111-1111-4111-8111-111111111111',
      dispositivoId: '22222222-2222-4222-8222-222222222222',
      dados: { nome: 'X' },
    })
    expect(corpo.aprovacao).toBeUndefined()
  })

  test('erro 409 vira ErroComando com o codigo', async () => {
    const { enviar } = montar({ status: 409, corpo: { ok: false, erro: { codigo: 'X', detalhes: { a: 1 } } } })
    const e = (await enviar('motel.configurar', { nome: 'X' }).catch((x: unknown) => x)) as ErroComando
    expect(e).toBeInstanceOf(ErroComando)
    expect(e.codigo).toBe('X')
    expect(e.detalhes).toEqual({ a: 1 })
  })

  test('falha de rede vira ErroComando FALHA_DE_REDE', async () => {
    const enviar = criarEnviarComando({
      fetch: async () => {
        throw new TypeError('Failed to fetch')
      },
      obterToken: async () => 't',
      obterMotelId: () => 'm',
      obterDispositivoId: () => 'd',
    })
    const e = (await enviar('motel.configurar', {}).catch((x: unknown) => x)) as ErroComando
    expect(e).toBeInstanceOf(ErroComando)
    expect(e.codigo).toBe('FALHA_DE_REDE')
  })

  test('resposta que nao e JSON vira FALHA_DE_REDE', async () => {
    const enviar = criarEnviarComando({
      fetch: async () => new Response('<html>bad gateway</html>', { status: 502 }),
      obterToken: async () => 't',
      obterMotelId: () => 'm',
      obterDispositivoId: () => 'd',
    })
    const e = (await enviar('motel.configurar', {}).catch((x: unknown) => x)) as ErroComando
    expect(e.codigo).toBe('FALHA_DE_REDE')
  })

  test('duas chamadas geram ids diferentes', async () => {
    const { fetch, enviar } = montar({ status: 200, corpo: { ok: true, resultado: {} } })
    await enviar('motel.configurar', { nome: 'A' })
    await enviar('motel.configurar', { nome: 'B' })
    const ids = fetch.mock.calls.map((c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string).id)
    expect(ids[0]).not.toBe(ids[1])
  })

  test('requisicao pendurada vira FALHA_DE_REDE pelo tempo limite e aborta o fetch', async () => {
    let sinal: AbortSignal | undefined
    const enviar = criarEnviarComando({
      fetch: (_url, init) =>
        new Promise<Response>((_ok, falhar) => {
          sinal = init.signal ?? undefined
          init.signal?.addEventListener('abort', () => falhar(new DOMException('tempo', 'TimeoutError')))
        }),
      obterToken: async () => 't',
      obterMotelId: () => 'm',
      obterDispositivoId: () => 'd',
      tempoLimiteMs: 20,
    })
    const e = (await enviar('motel.configurar', { nome: 'X' }).catch((x: unknown) => x)) as ErroComando
    expect(e).toBeInstanceOf(ErroComando)
    expect(e.codigo).toBe('FALHA_DE_REDE')
    expect(sinal?.aborted).toBe(true)
  })
})
