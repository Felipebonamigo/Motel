import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { ErroNegocio } from '@gestor/contratos'
import { lerAmbiente } from './ambiente.js'

// Unico arquivo da API que usa a chave de servico do Supabase (04-comandos-e-api.md §6); o lint proibe nos demais.
let cliente: SupabaseClient | undefined

function admin(): SupabaseClient {
  if (!cliente) {
    const amb = lerAmbiente()
    cliente = createClient(amb.SUPABASE_URL, amb.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return cliente
}

/** Cria o usuario no Auth (e-mail ja confirmado) e devolve o id. E-mail ja cadastrado -> LOGIN_DUPLICADO. */
export async function criarUsuarioAuth(email: string, senha: string): Promise<string> {
  const { data, error } = await admin().auth.admin.createUser({ email, password: senha, email_confirm: true })
  if (error) {
    if (error.code === 'email_exists') throw new ErroNegocio('LOGIN_DUPLICADO')
    throw error
  }
  return data.user.id
}

/** Compensacao de criarUsuarioAuth quando o insert no banco falha. */
export async function apagarUsuarioAuth(id: string): Promise<void> {
  const { error } = await admin().auth.admin.deleteUser(id)
  if (error) throw error
}
