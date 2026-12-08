// Prepara o projeto Supabase remoto para a API, sem que nenhum segredo passe pelo chat ou pelo git:
//   1. gera a senha do papel `app_servidor` e a aplica pela CLI (sessao de `npx supabase login`);
//   2. descobre o host do pooler e prova o isolamento por transacao (scripts/testar-pooler.mjs, decisao D6);
//   3. grava as variaveis de execucao num arquivo FORA do repositorio, para a hospedagem e os scripts.
// Uso: node scripts/preparar-remoto.mjs <project-ref> [arquivo-de-saida]
// Nada secreto e impresso: so o resultado da prova e o caminho do arquivo.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const [ref, saida = 'C:\\segredos\\motel-remoto.env'] = process.argv.slice(2)
if (!ref || !/^[a-z0-9]{20}$/.test(ref)) {
  console.error('uso: node scripts/preparar-remoto.mjs <project-ref> [arquivo-de-saida]')
  process.exit(1)
}
if (existsSync(saida)) {
  console.error(`${saida} ja existe: apague ou passe outro caminho (rodar de novo troca a senha do app_servidor)`)
  process.exit(1)
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
function cli(args) {
  return execFileSync(npx, ['supabase', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  })
}

// 1. senha do app_servidor: so letras e numeros (vai numa URL sem escape)
const senha = randomBytes(32).toString('base64url').replace(/[-_]/g, '').slice(0, 40)
const sqlTemp = join(tmpdir(), `app-servidor-${randomBytes(6).toString('hex')}.sql`)
writeFileSync(sqlTemp, `alter role app_servidor with password '${senha}';\n`, { mode: 0o600 })
try {
  cli(['db', 'query', `--remote=${ref}`, '--yes', '-f', sqlTemp])
} finally {
  rmSync(sqlTemp, { force: true })
}
console.log('senha do app_servidor aplicada')

// 2. chaves da API (anon e service_role)
const chaves = JSON.parse(cli(['projects', 'api-keys', '--project-ref', ref, '-o', 'json']))
const chave = (nome) => chaves.find((k) => k.name === nome)?.api_key
if (!chave('anon') || !chave('service_role')) throw new Error('chaves anon/service_role nao encontradas')

// 3. host do pooler (modo transacao, 6543): o cluster varia por projeto
let databaseUrl
for (const host of ['aws-0-sa-east-1.pooler.supabase.com', 'aws-1-sa-east-1.pooler.supabase.com']) {
  const url = `postgres://app_servidor.${ref}:${senha}@${host}:6543/postgres?sslmode=require`
  try {
    const out = execFileSync(process.execPath, ['scripts/testar-pooler.mjs'], {
      encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: url },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    console.log(`${host}: ${out.trim()}`)
    databaseUrl = url
    break
  } catch (e) {
    const msg = String(e.stderr || e.message).split('\n')[0].replaceAll(senha, '***')
    console.log(`${host}: ${msg}`)
    if (!/tenant|not found|ENOTFOUND/i.test(msg)) {
      process.exitCode = 1
      break
    }
  }
}
if (!databaseUrl) {
  console.error('POOLER sem sucesso: nada gravado. A senha do app_servidor ja foi trocada; rodar de novo gera outra.')
  process.exit(1)
}

mkdirSync(dirname(saida), { recursive: true })
writeFileSync(
  saida,
  [
    `DATABASE_URL=${databaseUrl}`,
    `SUPABASE_URL=https://${ref}.supabase.co`,
    `SUPABASE_ANON_KEY=${chave('anon')}`,
    `SUPABASE_SERVICE_ROLE_KEY=${chave('service_role')}`,
    `VITE_SUPABASE_URL=https://${ref}.supabase.co`,
    `VITE_SUPABASE_ANON_KEY=${chave('anon')}`,
    '',
  ].join('\n'),
  { mode: 0o600 },
)
console.log(`variaveis gravadas em ${saida} (fora do git; mover para o gerenciador de senhas)`)
