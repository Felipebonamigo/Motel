// Semeia o banco LOCAL com o motel `demo` e um usuario por papel. Idempotente. Dados ficticios.
// Uso: node scripts/semear.mjs   (depois de `npx supabase start` e `node scripts/env-local.mjs`)
import { createClient } from '@supabase/supabase-js'
import postgres from 'postgres'

process.loadEnvFile('.env.local')
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL_ADMIN } = process.env

const host = new URL(SUPABASE_URL).hostname
if (host !== '127.0.0.1' && host !== 'localhost') {
  console.error(`semear recusa rodar fora do banco local (SUPABASE_URL aponta para ${host})`)
  process.exit(1)
}

const SLUG = 'demo'
const SENHA = 'senha-de-teste-123'
const USUARIOS = [
  { papel: 'dono', nome: 'Dono Demo' },
  { papel: 'gerente', nome: 'Gerente Demo' },
  { papel: 'recepcao', nome: 'Recepção Demo' },
  { papel: 'camareira', nome: 'Camareira Demo' },
]

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const sql = postgres(DATABASE_URL_ADMIN, { max: 1, onnotice: () => {} })

try {
  const [motel] = await sql`insert into moteis (nome, slug) values ('Motel Demonstração', ${SLUG})
    on conflict (slug) do update set nome = excluded.nome returning id`

  const { data: lista, error: erroLista } = await admin.auth.admin.listUsers({ perPage: 1000 })
  if (erroLista) throw erroLista

  for (const u of USUARIOS) {
    const email = `${u.papel}.${SLUG}@exemplo.test`
    let id = lista.users.find((x) => x.email === email)?.id
    if (id) {
      const { error } = await admin.auth.admin.updateUserById(id, { password: SENHA })
      if (error) throw error
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true })
      if (error) throw error
      id = data.user.id
    }
    await sql`insert into perfis (usuario_id, nome) values (${id}, ${u.nome})
      on conflict (usuario_id) do update set nome = excluded.nome`
    const [membro] = await sql`select id from membros where motel_id = ${motel.id} and usuario_id = ${id}`
    if (membro) await sql`update membros set papel = ${u.papel}, ativo = true where id = ${membro.id}`
    else await sql`insert into membros (motel_id, usuario_id, papel) values (${motel.id}, ${id}, ${u.papel})`
    console.log(`ok ${email} (${u.papel})`)
  }
  console.log(`motel ${SLUG} pronto; senha de todos: ${SENHA}`)
} finally {
  await sql.end()
}
