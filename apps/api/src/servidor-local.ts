// Servidor de desenvolvimento: `npm run dev -w apps/api` (le .env.local da raiz).
import { serve } from '@hono/node-server'
import { criarApp } from './app.js'

const porta = 8787
serve({ fetch: criarApp().fetch, port: porta }, () => {
  console.log(`API local em http://localhost:${porta}`)
})
