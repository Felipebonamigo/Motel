import { Hono } from 'hono'
import { executarComando, type Meta } from './executar-comando.js'
import { criarLimiteFalhas } from './limite-falhas.js'

export interface OpcoesApp {
  /** Unica fonte de "agora" da API. Testes injetam um relogio falso. */
  relogio?: () => Date
  /** Falhas (400/401) aceitas por IP na janela antes de responder 429. Padrao: 30 em 10 minutos. */
  limiteFalhas?: { maximo: number; janelaMs: number }
  /** So para teste: substitui ou acrescenta manipuladores por tipo. */
  manipuladores?: Meta['manipuladores']
}

export function criarApp(opcoes: OpcoesApp = {}): Hono {
  const relogio = opcoes.relogio ?? (() => new Date())
  const limite = criarLimiteFalhas(opcoes.limiteFalhas ?? { maximo: 30, janelaMs: 10 * 60_000 })
  const app = new Hono()

  app.get('/api/saude', (c) => c.json({ ok: true, agora: relogio().toISOString() }))

  app.post('/api/comandos', async (c) => {
    const agora = relogio()
    // Atras de um proxy confiavel (Hostinger), o IP real e o ULTIMO de x-forwarded-for: e o que o proxy
    // acrescentou. Os anteriores vem do cliente e podem ser inventados. IP invalido vira null em registrarAcesso.
    const ip = c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() || undefined
    // bloqueado: responde antes do Auth e do banco, e sem linha em `acessos` (e o que o limite protege)
    if (limite.bloqueado(ip ?? 'sem-ip', agora)) {
      return c.json({ ok: false, erro: { codigo: 'MUITAS_TENTATIVAS' } }, 429)
    }
    let corpo: unknown
    try {
      corpo = await c.req.json()
    } catch {
      corpo = undefined // vira 400 ENTRADA_INVALIDA no pipeline
    }
    const auth = c.req.header('authorization')
    const token = auth?.startsWith('Bearer ') ? auth.slice('Bearer '.length).trim() : undefined
    const r = await executarComando(corpo, token, { ip, agora, manipuladores: opcoes.manipuladores })
    if (r.status === 400 || r.status === 401) limite.registrarFalha(ip ?? 'sem-ip', agora)
    return c.json(r.corpo, r.status)
  })

  return app
}
