// Script de plataforma: cria um motel e o usuario dono. Uso unico por motel (recusa slug existente).
// Uso (variaveis do projeto ALVO passadas por arquivo de ambiente fora do git, nunca no chat):
//   node --env-file=<arquivo> scripts/criar-motel.mjs <slug> "<nome do motel>" <email-do-dono> "<nome do dono>"
// Variaveis: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL_ADMIN, SENHA_INICIAL_DONO.
// O dono troca a senha no primeiro acesso.
import { createClient } from '@supabase/supabase-js'
import postgres from 'postgres'

const [slug, nomeMotel, email, nomeDono] = process.argv.slice(2)
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL_ADMIN, SENHA_INICIAL_DONO } = process.env

function parar(msg) {
  console.error(msg)
  process.exit(1)
}

if (!slug || !nomeMotel || !email || !nomeDono) parar('uso: criar-motel.mjs <slug> "<nome>" <email-do-dono> "<nome do dono>"')
if (!/^[a-z0-9-]{3,40}$/.test(slug)) parar('slug: 3 a 40 caracteres, so a-z, 0-9 e hifen')
if (!email.includes('@')) parar('email do dono invalido')
for (const [k, v] of Object.entries({ SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL_ADMIN, SENHA_INICIAL_DONO })) {
  if (!v) parar(`variavel ${k} ausente`)
}
if (SENHA_INICIAL_DONO.length < 12) parar('SENHA_INICIAL_DONO precisa de pelo menos 12 caracteres')

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const sql = postgres(DATABASE_URL_ADMIN, { max: 1, onnotice: () => {} })

try {
  const [existe] = await sql`select 1 from moteis where slug = ${slug}`
  if (existe) parar(`motel ${slug} ja existe; nada feito`)

  const { data, error } = await admin.auth.admin.createUser({
    email: email.trim().toLowerCase(),
    password: SENHA_INICIAL_DONO,
    email_confirm: true,
  })
  if (error) parar(`falha ao criar o usuario: ${error.message}`)
  const usuarioId = data.user.id

  try {
    await sql.begin(async (tx) => {
      const [motel] = await tx`insert into moteis (nome, slug) values (${nomeMotel}, ${slug}) returning id`
      await tx`insert into perfis (usuario_id, nome) values (${usuarioId}, ${nomeDono})`
      await tx`insert into membros (motel_id, usuario_id, papel) values (${motel.id}, ${usuarioId}, 'dono')`
    })
  } catch (e) {
    // sem motel, o usuario recem-criado nao serve para nada: desfaz no Auth
    await admin.auth.admin.deleteUser(usuarioId)
    throw e
  }
  console.log(`motel ${slug} criado; dono ${email} entra com o codigo "${slug}"`)
} finally {
  await sql.end()
}
