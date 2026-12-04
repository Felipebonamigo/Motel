import { z } from 'zod'

const EsquemaAmbiente = z.object({
  DATABASE_URL: z.string().min(1),
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  DOMINIO_APP: z.string().min(1),
})

export type Ambiente = z.infer<typeof EsquemaAmbiente>

/** Le e valida as variaveis de ambiente da API. Lanca se faltar alguma. */
export function lerAmbiente(): Ambiente {
  const r = EsquemaAmbiente.safeParse(process.env)
  if (!r.success) {
    const faltando = r.error.issues.map((i) => i.path.join('.')).join(', ')
    throw new Error(`variaveis de ambiente invalidas ou ausentes: ${faltando}`)
  }
  return r.data
}
