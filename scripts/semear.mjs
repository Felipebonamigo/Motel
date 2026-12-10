// Semeia o banco LOCAL com o motel `demo` (4 usuarios, catalogo, tabela). Idempotente. Dados ficticios.
// Uso: node scripts/semear.mjs   (depois de `npx supabase start` e `node scripts/env-local.mjs`)
import { criarMotelDemo } from './demo.mjs'

try {
  const d = await criarMotelDemo('demo')
  for (const [papel, u] of Object.entries(d.usuarios)) console.log(`ok ${u.email} (${papel})`)
  console.log(`motel ${d.slug} pronto; senha de todos: ${d.senha}`)
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
