import postgres from 'postgres'

export type Sql = postgres.Sql

// Conexoes do banco LOCAL (supabase start). Senhas fixas de desenvolvimento, nunca usadas fora daqui.
export const sqlAdmin: Sql = postgres('postgres://postgres:postgres@127.0.0.1:54322/postgres', {
  onnotice: () => {},
})

export const sqlServidor: Sql = postgres(
  'postgres://app_servidor:dev-local-apenas@127.0.0.1:54322/postgres',
  { prepare: false, onnotice: () => {} },
)

export async function comoServidor<T>(
  motelId: string | null,
  usuarioId: string | null,
  fn: (tx: Sql) => Promise<T>,
): Promise<T> {
  return sqlServidor.begin(async (tx) => {
    if (motelId !== null && usuarioId !== null) {
      await tx`select set_config('app.motel_id', ${motelId}, true), set_config('app.usuario_id', ${usuarioId}, true)`
    }
    return fn(tx as unknown as Sql)
  }) as Promise<T>
}
