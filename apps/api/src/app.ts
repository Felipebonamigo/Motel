import { Hono } from 'hono'

export interface OpcoesApp {
  /** Unica fonte de "agora" da API. Testes injetam um relogio falso. */
  relogio?: () => Date
}

export function criarApp(opcoes: OpcoesApp = {}): Hono {
  const relogio = opcoes.relogio ?? (() => new Date())
  const app = new Hono()

  app.get('/api/saude', (c) => c.json({ ok: true, agora: relogio().toISOString() }))

  return app
}
