// Grava .env.local com as variaveis do Supabase LOCAL (supabase start). Nunca usar com projeto remoto.
import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const saida = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })

const status = {}
for (const linha of saida.split(/\r?\n/)) {
  const m = linha.match(/^([A-Z0-9_]+)="?(.*?)"?$/)
  if (m) status[m[1]] = m[2]
}

for (const chave of ['API_URL', 'ANON_KEY', 'SERVICE_ROLE_KEY', 'DB_URL']) {
  if (!status[chave]) throw new Error(`supabase status nao devolveu ${chave}; o banco local esta no ar?`)
}

const variaveis = {
  SUPABASE_URL: status.API_URL,
  SUPABASE_ANON_KEY: status.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
  DATABASE_URL: 'postgres://app_servidor:dev-local-apenas@127.0.0.1:54322/postgres',
  DATABASE_URL_ADMIN: status.DB_URL,
  DOMINIO_APP: 'exemplo.test',
  // lidas pelo Vite (apps/web): entram no bundle do navegador, so valores publicos
  VITE_SUPABASE_URL: status.API_URL,
  VITE_SUPABASE_ANON_KEY: status.ANON_KEY,
  VITE_DOMINIO_APP: 'exemplo.test',
}

writeFileSync(
  '.env.local',
  Object.entries(variaveis)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n') + '\n',
)
console.log('.env.local gravado:', Object.keys(variaveis).join(', '))
