// Servidor de producao: um aplicativo Node so (design D14). API em /api/*, SPA no resto.
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { secureHeaders } from 'hono/secure-headers'
import { criarApp, type OpcoesApp } from './app.js'

export interface OpcoesServidor extends OpcoesApp {
  /** Pasta do build da web (`apps/web/dist`). */
  pastaWeb: string
}

const SEM_CACHE = 'no-cache'
const IMUTAVEL = 'public, max-age=31536000, immutable'

export function criarServidor(opcoes: OpcoesServidor): Hono {
  const { pastaWeb } = opcoes
  const app = new Hono()
  // antes de tudo, para valer tambem nas rotas da API: sem iframe de outro site (clickjacking do login),
  // sem adivinhar tipo de arquivo, sem vazar a URL em Referer
  app.use('*', secureHeaders({ xFrameOptions: 'DENY', referrerPolicy: 'no-referrer' }))
  app.route('/', criarApp(opcoes))

  // rota de API desconhecida: 404 JSON, nunca o index.html
  app.all('/api/*', (c) => c.json({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } }, 404))

  // arquivos com hash no nome: cache para sempre
  // (onFound do serveStatic roda depois de a resposta existir: o cabeçalho entra aqui, na volta)
  app.use('/assets/*', async (c, next) => {
    await next()
    if (c.res.ok) c.res.headers.set('Cache-Control', IMUTAVEL)
  })
  app.use('/assets/*', serveStatic({ root: pastaWeb }))
  app.all('/assets/*', (c) => c.notFound())

  // index.html, sw.js, manifest e icones: sempre revalidar (o app nao pode ficar preso numa versao velha)
  app.use('*', async (c, next) => {
    await next()
    if (c.res.ok && !c.req.path.startsWith('/api/')) c.res.headers.set('Cache-Control', SEM_CACHE)
  })
  app.use('*', serveStatic({ root: pastaWeb }))

  // rotas da SPA (/mapa, /entrar...): o shell decide a tela
  app.get('*', async (c) => {
    return c.html(await readFile(join(pastaWeb, 'index.html'), 'utf8'))
  })

  return app
}

if (import.meta.main) {
  const porta = Number(process.env.PORT ?? 3000)
  const pastaWeb = resolve(import.meta.dirname, '../../web/dist')
  serve({ fetch: criarServidor({ pastaWeb }).fetch, port: porta }, (info) =>
    console.log(`servidor em http://localhost:${info.port} (web: ${pastaWeb})`),
  )
}
