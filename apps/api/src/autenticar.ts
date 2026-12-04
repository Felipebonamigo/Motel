import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { lerAmbiente } from './ambiente.js'

let cliente: SupabaseClient | undefined

function supabase(): SupabaseClient {
  if (!cliente) {
    const amb = lerAmbiente()
    cliente = createClient(amb.SUPABASE_URL, amb.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return cliente
}

/**
 * Id do usuario dono do token, ou null se ausente/invalido.
 * atalho: uma ida ao Auth por comando; trocar por verificacao local via JWKS acima de ~20 comandos/s
 */
export async function autenticar(token: string | undefined): Promise<string | null> {
  if (!token) return null
  try {
    const { data, error } = await supabase().auth.getUser(token)
    if (error || !data.user) return null
    return data.user.id
  } catch {
    return null
  }
}
