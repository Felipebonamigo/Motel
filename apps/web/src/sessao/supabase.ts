import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let cliente: SupabaseClient | undefined

/** Cliente do Supabase do navegador: so le (RLS) e autentica. Escrita e sempre `enviarComando`. */
export function obterSupabase(): SupabaseClient {
  if (!cliente) {
    const url = import.meta.env.VITE_SUPABASE_URL
    const chave = import.meta.env.VITE_SUPABASE_ANON_KEY
    if (!url || !chave) throw new Error('VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY sao obrigatorias')
    cliente = createClient(url, chave)
  }
  return cliente
}

/** Ha sessao do supabase-js guardada neste aparelho (chave `sb-<projeto>-auth-token`)? */
export function existeSessaoGuardada(): boolean {
  return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
}
