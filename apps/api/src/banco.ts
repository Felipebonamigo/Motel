// UNICO arquivo da API que importa o cliente `postgres` (regra de lint em eslint.config.js).
// Toda leitura/escrita de negocio passa por `comTenant`: uma transacao com o motel fixado.
import postgres from 'postgres'
import { z } from 'zod'
import { lerAmbiente } from './ambiente.js'

export type Sql = postgres.Sql

const Uuid = z.uuid()
const Ip = z.union([z.ipv4(), z.ipv6()])

let conexao: Sql | undefined

// Conexao criada no primeiro uso. max: 1 + prepare: false: compativel com o pooler em modo transacao.
function sql(): Sql {
  conexao ??= postgres(lerAmbiente().DATABASE_URL, { prepare: false, max: 1, onnotice: () => {} })
  return conexao
}

/** Abre uma transacao com `app.motel_id` e `app.usuario_id` fixados so para ela. */
export async function comTenant<T>(motelId: string, usuarioId: string, fn: (tx: Sql) => Promise<T>): Promise<T> {
  Uuid.parse(motelId)
  Uuid.parse(usuarioId)
  return sql().begin(async (tx) => {
    await tx`select set_config('app.motel_id', ${motelId}, true), set_config('app.usuario_id', ${usuarioId}, true)`
    return fn(tx as unknown as Sql)
  }) as Promise<T>
}

/**
 * Registra a requisicao em `acessos` (Marco Civil), fora de transacao de motel.
 * Id que nao e uuid vira null. Nunca lanca: falha vai para o console.
 */
export async function registrarAcesso(a: {
  motelId?: string | null
  usuarioId?: string | null
  ip?: string
  porta?: number
  metodo: string
  rota: string
  status: number
}): Promise<void> {
  const motelId = Uuid.safeParse(a.motelId).success ? a.motelId! : null
  const usuarioId = Uuid.safeParse(a.usuarioId).success ? a.usuarioId! : null
  const ip = Ip.safeParse(a.ip).success ? a.ip! : null
  const gravar = (motel: string | null) =>
    sql()`insert into acessos (motel_id, usuario_id, ip, porta, metodo, rota, status)
      values (${motel}, ${usuarioId}, ${ip}, ${a.porta ?? null}, ${a.metodo}, ${a.rota}, ${a.status})`
  try {
    try {
      await gravar(motelId)
    } catch (erro) {
      // motelId e uuid valido, mas o motel nao existe (FK): grava o acesso mesmo assim, sem motel
      if ((erro as { code?: string }).code !== '23503') throw erro
      await gravar(null)
    }
  } catch (erro) {
    console.error('registrarAcesso falhou', erro)
  }
}
