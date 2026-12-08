// Cadastra a conexao de ADMIN (usuario postgres, sessao do pooler, 5432) do projeto remoto:
//   - testa a conexao;
//   - grava BACKUP_DATABASE_URL no repositorio privado de backup (gh secret set, pelo stdin);
//   - acrescenta DATABASE_URL_ADMIN ao arquivo de segredos (fora do git), usado por scripts/criar-motel.mjs.
// A senha chega por variavel de ambiente (SENHA_POSTGRES), digitada escondida no PowerShell; nada e impresso.
// Uso: ver docs/operacao/deploy.md §8.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import postgres from 'postgres'

const [ref, repoBackup, arquivo = 'C:\\segredos\\motel-remoto.env'] = process.argv.slice(2)
const senha = process.env.SENHA_POSTGRES
if (!ref || !repoBackup || !senha) {
  console.error('uso: $env:SENHA_POSTGRES=...; node scripts/cadastrar-admin-remoto.mjs <ref> <dono/repo-backup> [arquivo]')
  process.exit(1)
}

const url = `postgres://postgres.${ref}:${encodeURIComponent(senha)}@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require`
const sql = postgres(url, { max: 1, onnotice: () => {} })
try {
  const [r] = await sql`select current_user as u, (select count(*) from public.moteis)::int as n`
  console.log(`conexao ok: usuario=${r.u}, moteis=${r.n}`)
} catch (e) {
  console.error('conexao falhou:', String(e.message).replaceAll(senha, '***'))
  process.exit(1)
} finally {
  await sql.end()
}

execFileSync('gh', ['secret', 'set', 'BACKUP_DATABASE_URL', '-R', repoBackup], {
  input: url,
  stdio: ['pipe', 'ignore', 'inherit'],
})
appendFileSync(arquivo, `DATABASE_URL_ADMIN=${url}\n`)
console.log(`BACKUP_DATABASE_URL cadastrada em ${repoBackup}; DATABASE_URL_ADMIN acrescentada a ${arquivo}`)
