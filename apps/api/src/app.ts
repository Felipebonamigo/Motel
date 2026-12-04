import { Hono } from 'hono'
import { executarComando } from './executar-comando.js'

export interface OpcoesApp {
  /** Unica fonte de "agora" da API. Testes injetam um relogio falso. */
  relogio?: () => Date
}

export function criarApp(opcoes: OpcoesApp = {}): Hono {
  const relogio = opcoes.relogio ?? (() => new Date())
  const app = new Hono()

  app.get('/api/saude', (c) => c.json({ ok: true, agora: relogio().toISOString() }))

  app.post('/api/comandos', async (c) => {
    const agora = relogio()
    let corpo: unknown
    try {
      corpo = await c.req.json()
    } catch {
      corpo = undefined // vira 400 ENTRADA_INVALIDA no pipeline
    }
    const auth = c.req.header('authorization')
    const token = auth?.startsWith('Bearer ') ? auth.slice('Bearer '.length).trim() : undefined
    // Atras de um proxy confiavel (Hostinger), o IP real e o ULTIMO de x-forwarded-for: e o que o proxy
    // acrescentou. Os anteriores vem do cliente e podem ser inventados. IP invalido vira null em registrarAcesso.
    const ip = c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() || undefined
    const r = await executarComando(corpo, token, { ip, agora })
    return c.json(r.corpo, r.status)
  })

  return app
}
