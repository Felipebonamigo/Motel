import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Papel } from '@gestor/contratos'
import { sqlAdmin } from './banco.js'

// Variaveis do Supabase LOCAL, gravadas por `node scripts/env-local.mjs`.
try {
  process.loadEnvFile('.env.local')
} catch {
  throw new Error('.env.local ausente: rode `node scripts/env-local.mjs` com o banco local no ar')
}

export const ambiente = {
  url: process.env.SUPABASE_URL!,
  anonKey: process.env.SUPABASE_ANON_KEY!,
  serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
}

const semSessao = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(ambiente.url, ambiente.serviceKey, semSessao)

export interface UsuarioTeste {
  id: string
  email: string
  senha: string
  cliente: SupabaseClient
}

export async function criarMotel(nome = 'Motel de Teste'): Promise<{ id: string; slug: string }> {
  const slug = `teste-${randomUUID().slice(0, 8)}`
  const [m] = await sqlAdmin`insert into moteis (nome, slug) values (${nome}, ${slug}) returning id, slug`
  return { id: m!.id as string, slug: m!.slug as string }
}

export async function criarUsuario(motelId: string, papel: Papel): Promise<UsuarioTeste> {
  const email = `${papel}.${randomUUID().slice(0, 8)}@exemplo.test`
  const senha = `senha-de-teste-${randomUUID().slice(0, 8)}`
  const criado = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true })
  if (criado.error) throw criado.error
  const id = criado.data.user.id

  await sqlAdmin`insert into membros (motel_id, usuario_id, papel) values (${motelId}, ${id}, ${papel})`
  await sqlAdmin`insert into perfis (usuario_id, nome) values (${id}, ${`Pessoa ${papel}`})`

  const cliente = createClient(ambiente.url, ambiente.anonKey, semSessao)
  const entrou = await cliente.auth.signInWithPassword({ email, password: senha })
  if (entrou.error) throw entrou.error
  return { id, email, senha, cliente }
}
