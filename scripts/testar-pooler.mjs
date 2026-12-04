// Prova que set_config(..., true) vale so para a transacao, inclusive atras do pooler (design D6).
// Uso: $env:DATABASE_URL = '<url do app_servidor>'; node scripts/testar-pooler.mjs
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('defina DATABASE_URL')
  process.exit(1)
}

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} })
const id = randomUUID()
try {
  const fixado = await sql.begin(async (tx) => {
    await tx`select set_config('app.motel_id', ${id}, true)`
    return (await tx`select app.motel_atual() as m`)[0].m
  })
  const solto = await sql.begin(async (tx) => (await tx`select app.motel_atual() as m`)[0].m)
  if (fixado === id && solto === null) {
    console.log('POOLER OK')
  } else {
    console.error(`POOLER FALHOU: fixado=${fixado} (esperado ${id}), solto=${solto} (esperado null)`)
    process.exitCode = 1
  }
} catch (erro) {
  console.error('POOLER FALHOU:', erro.message)
  process.exitCode = 1
} finally {
  await sql.end()
}
