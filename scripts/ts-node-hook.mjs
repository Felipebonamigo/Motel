// Permite rodar os .ts do monorepo direto no Node 24 (que ja remove tipos sozinho):
// o codigo importa './x.js' (padrao NodeNext), mas no disco so existe './x.ts'.
// Uso: node --import ./scripts/ts-node-hook.mjs arquivo.ts
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(especificador, contexto, proximo) {
    if (especificador.startsWith('.') && especificador.endsWith('.js') && contexto.parentURL?.startsWith('file:')) {
      const ts = new URL(especificador.replace(/\.js$/, '.ts'), contexto.parentURL)
      if (!existsSync(fileURLToPath(new URL(especificador, contexto.parentURL))) && existsSync(fileURLToPath(ts))) {
        return proximo(ts.href, contexto)
      }
    }
    return proximo(especificador, contexto)
  },
})
